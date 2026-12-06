# Greenlight — System Architecture

Greenlight is a swipe-to-apply job matching app. Users upload a resume, swipe through jobs ranked by how well they match it, and receive the direct application link by email when they swipe right.

This document describes the production architecture on **Google Cloud**, the **Android app** published on Google Play, and how the system scales from launch (**up to 10k users**) to hundreds of thousands without a rewrite.

---

## 1. Goals and constraints

| Goal | Decision |
| --- | --- |
| Ship to Google Play fast with the existing React UI | **Capacitor** wraps the Vite/React app as a native Android app (one codebase for web + Android). |
| Low ops burden for a small team | **Serverless-first on GCP**: Cloud Run, Cloud SQL, Cloud Tasks, Cloud Scheduler. No clusters to manage. |
| Handle 10k users cheaply, scale to 500k+ without re-architecture | Stateless API that scales horizontally; all slow work runs asynchronously in queues; Postgres scaled vertically, then with read replicas. |
| Never lose a "swipe right → email" | The match row is the outbox; Cloud Tasks retries; a scheduled sweeper re-enqueues anything stuck. |
| Protect personal data (resumes, emails) | Firebase Auth with verified emails, private bucket with signed URLs, least-privilege service accounts, in-app account deletion (a Play requirement). |

---

## 2. System overview

```mermaid
flowchart LR
  subgraph Device["Android device"]
    APP["Greenlight app<br/>(React + Capacitor WebView)"]
  end

  subgraph Firebase
    AUTH["Firebase Auth<br/>(email link + Google)"]
  end

  subgraph GCP["Google Cloud project (per environment)"]
    API["Cloud Run<br/>greenlight-api (NestJS)"]
    SQL[("Cloud SQL<br/>PostgreSQL 17")]
    GCS[("Cloud Storage<br/>private resume bucket")]
    TQ["Cloud Tasks<br/>application-emails<br/>resume-parsing"]
    SCHED["Cloud Scheduler<br/>sweep every 5 min"]
    SM["Secret Manager"]
    MIG["Cloud Run Job<br/>greenlight-migrate"]
    OBS["Cloud Logging / Monitoring<br/>Uptime checks + alerts"]
  end

  SG["SendGrid<br/>(transactional email)"]
  INBOX["User inbox"]
  JOBSITE["Employer apply page"]

  APP -- "sign in" --> AUTH
  APP -- "HTTPS + Firebase ID token" --> API
  APP -- "PUT resume (signed URL)" --> GCS
  API --> SQL
  API -- "sign URLs, read files" --> GCS
  API -- "enqueue" --> TQ
  TQ -- "POST /internal/tasks/* (OIDC)" --> API
  SCHED -- "POST /internal/cron/sweep (OIDC)" --> API
  API -- "send email" --> SG --> INBOX
  INBOX -- "Apply ↗" --> JOBSITE
  API -. secrets .-> SM
  MIG --> SQL
  API -. logs/metrics .-> OBS
```

### Components

| Component | Technology | Responsibility |
| --- | --- | --- |
| Mobile app | React 19 + Vite + Tailwind + Framer Motion, packaged with **Capacitor 9** | UI, swipe physics, offline-tolerant local state, Android back button, Custom Tabs for apply links. |
| Identity | **Firebase Auth** | Passwordless email-link sign-in (the onboarding email field becomes the sign-in step) and Google sign-in. The API only trusts **verified** emails, so links are never sent to someone else's inbox. |
| API | **NestJS 12** on **Cloud Run** (`server/`) | Stateless REST API: resumes, feed, swipes, matches, account. Also hosts the internal task handlers. |
| Database | **Cloud SQL for PostgreSQL 17** via **Drizzle ORM** | Users, resumes, jobs, swipes, matches. Point-in-time recovery, optional regional HA. |
| File storage | **Cloud Storage** | Private bucket for resumes. Clients upload directly with V4 signed URLs (10 MB cap enforced by the URL), so files never pass through the API. |
| Async work | **Cloud Tasks** | `resume-parsing` (PDF/DOCX → text → skills) and `application-emails` (rate-limited, retried with backoff). |
| Safety net | **Cloud Scheduler** | Calls `/internal/cron/sweep` every 5 min to re-enqueue stuck parses and unsent emails. |
| Email | **SendGrid** (HTTP API) | Branded "It's a match — Apply ↗" emails. Swappable behind the `EmailSender` interface. |
| Secrets | **Secret Manager** | `database-url`, `sendgrid-api-key`, injected as env vars by Cloud Run. |
| Delivery | **GitHub Actions** + Workload Identity Federation | CI, image build, migrations, Cloud Run rollout, signed AAB upload to Google Play. No long-lived GCP keys. |
| Infra as code | **Terraform** (`infra/terraform/`) | Everything above, one GCP project per environment (`staging`, `prod`). |

---

## 3. Key flows

### 3.1 Onboarding: sign in, upload resume, get matched

```mermaid
sequenceDiagram
  autonumber
  participant U as App
  participant FA as Firebase Auth
  participant API as API (Cloud Run)
  participant GCS as Cloud Storage
  participant CT as Cloud Tasks
  participant DB as Postgres

  U->>FA: Email link / Google sign-in
  FA-->>U: ID token (email_verified)
  U->>API: POST /resumes {fileName, contentType, sizeBytes}
  API->>DB: insert resume (pending_upload)
  API-->>U: {resume, upload: {url, headers}}
  U->>GCS: PUT file (signed URL, ≤10 MB)
  U->>API: POST /resumes/:id/complete
  API->>GCS: exists?
  API->>DB: status = uploaded
  API->>CT: enqueue parse-resume
  CT->>API: POST /internal/tasks/parse-resume (OIDC)
  API->>GCS: download
  API->>API: extract text (unpdf / mammoth) → skills
  API->>DB: status = parsed, skills
  loop Progress bar
    U->>API: GET /resumes/:id
  end
  U->>API: GET /jobs/feed
  API->>DB: unswiped open jobs ranked by skill overlap
  API-->>U: cards with matchScore
```

The onboarding progress bar ("Matching your resume to open roles…") is driven by polling `GET /resumes/:id` until `status = parsed`.

### 3.2 Swipe right: match and email the application link

```mermaid
sequenceDiagram
  autonumber
  participant U as App
  participant API as API
  participant DB as Postgres
  participant CT as Cloud Tasks
  participant SG as SendGrid

  U->>API: POST /swipes {jobId, direction: right}
  API->>DB: BEGIN; upsert swipe; insert match (email_status = pending); COMMIT
  API->>CT: enqueue send-application-email {matchId}
  API-->>U: 201 {matchId} → "Match! Application link sent to your email."
  CT->>API: POST /internal/tasks/send-application-email
  API->>DB: claim: UPDATE … SET email_status = sending WHERE status IN (pending, failed) RETURNING
  API->>SG: send email
  API->>DB: email_status = sent
  Note over CT,API: Non-2xx → Cloud Tasks retries (5s → 10 min backoff, 10 attempts)
  Note over API,DB: Sweeper re-enqueues pending/failed matches older than 10 min
```

Guarantees:

- **Idempotent swipes.** `(user_id, job_id)` is the swipe primary key, so client retries never double-match or double-email.
- **At-least-once delivery, effectively once.** The match row doubles as a transactional outbox. A conditional "claim" update stops concurrent or duplicate deliveries from sending twice. The only duplicate window is a crash between the provider accepting the email and the `sent` update, after a 10-minute lease.
- **Rewind** (`DELETE /swipes/:jobId`) removes the swipe and the match. If the email hasn't gone out yet it never will, because the claim finds no row.

### 3.3 Account deletion (Google Play requirement)

`DELETE /me` removes the user's rows (resumes, swipes, and matches cascade), deletes the stored resume files, and deletes the Firebase identity. The same endpoint backs the in-app "Delete account" action and the web deletion page you list in the Play Console.

---

## 4. Data model

```mermaid
erDiagram
  users ||--o{ resumes : uploads
  users ||--o{ swipes : makes
  users ||--o{ matches : has
  jobs  ||--o{ swipes : receives
  jobs  ||--o{ matches : "matched in"

  users {
    uuid id PK
    text firebase_uid UK
    text email
  }
  resumes {
    uuid id PK
    uuid user_id FK
    text object_key
    resume_status status "pending_upload|uploaded|parsed|failed"
    text[] skills
    text[] skill_keys
  }
  jobs {
    uuid id PK
    text external_id UK
    text title
    text company
    text[] skill_keys "GIN index"
    timestamptz posted_at
    timestamptz closed_at
  }
  swipes {
    uuid user_id PK
    uuid job_id PK
    swipe_direction direction "right|left|save"
  }
  matches {
    uuid id PK
    uuid user_id FK
    uuid job_id FK
    int match_score
    email_status email_status "pending|sending|sent|failed"
    int email_attempts
  }
```

Indexes cover every hot path: feed exclusion (`swipes` PK), ranking (`jobs.skill_keys` GIN plus a partial index on open jobs), history lists (`(user_id, created_at desc)`), and the sweeper (partial index on unsent matches). The schema lives in [server/src/db/schema.ts](../server/src/db/schema.ts). Migrations are generated SQL in [server/drizzle/](../server/drizzle/).

---

## 5. API

Every route except health checks requires `Authorization: Bearer <Firebase ID token>`.

| Method & path | Purpose |
| --- | --- |
| `GET /healthz`, `GET /readyz` | Liveness / readiness (DB ping). Public. |
| `GET /me` · `DELETE /me` | Current user · delete account and all data. |
| `POST /resumes` | Create a resume record and get a signed upload URL. |
| `POST /resumes/:id/complete` | Confirm the upload and start parsing. |
| `GET /resumes/:id` · `GET /resumes/current` | Parsing status and extracted skills. |
| `GET /jobs/feed?limit=20` | Ranked, unswiped jobs. Returns `409 RESUME_REQUIRED` or `409 RESUME_PROCESSING` when there's nothing to match against yet. |
| `GET /jobs/:id` | Job detail with match score. |
| `POST /swipes` `{jobId, direction: right\|left\|save}` | Record a decision. `right` creates a match and emails the link. A saved job can later become `right` or `left`. |
| `DELETE /swipes/:jobId` | Rewind. |
| `GET /matches?before=&limit=` · `GET /saved` | History lists with keyset pagination. |
| `POST /internal/tasks/:name` · `POST /internal/cron/sweep` | Cloud Tasks / Scheduler only. Requires a Google-signed OIDC token for the invoker service account. |

---

## 6. Scalability

### 6.1 Capacity at launch (≤ 10k users)

Assume 30% daily actives (3k DAU), 60 swipes and 10 sessions per user per day, and peaks of 5× the average:

| Metric | Estimate | Headroom |
| --- | --- | --- |
| API requests | ~250k/day → ~3 req/s average, ~15 req/s peak | One Cloud Run instance at concurrency 80 serves several hundred req/s for these I/O-bound endpoints. |
| Swipes written | ~180k/day | Single-row PK inserts; trivial for Postgres. |
| Emails | ~20k/day (≈1 in 9 swipes is right) | The queue is capped at 20/s, which is 1.7M/day. |
| Resume parses | A few hundred per day, CPU-bound for 100–500 ms each | The queue is capped at 10 concurrent so API latency is protected. |
| Data | < 5 GB in Postgres, ~2 GB of resumes | `db-custom-1-3840` (1 vCPU / 3.75 GB) with autoresizing SSD. |

### 6.2 What scales how

| Layer | Mechanism | Limits / knobs |
| --- | --- | --- |
| API | Stateless containers. Cloud Run autoscales on concurrency and CPU; `min_instances = 1` in prod removes cold starts. | `api_max_instances`. Keep `max_instances × DB_POOL_MAX` ≤ ~80% of Postgres `max_connections` (defaults: 10 × 5 = 50 of 200). |
| Uploads | Direct-to-GCS signed URLs. | Effectively unlimited; the API only signs. |
| Background work | Cloud Tasks queues with independent rate and concurrency limits and retries. | Raise `max_dispatches_per_second` as the email plan allows. |
| Feed query | Overlap ranking runs in Postgres with the GIN index; only `limit` rows are returned. | Fine to ~50k open jobs. Beyond that, see the roadmap. |
| Database | Vertical scaling first (4–8 vCPU handles hundreds of thousands of users), with Query Insights to find hot queries. | Read replicas next. |
| Abuse | Per-instance throttling (300 req/min/IP, 60 swipes/min). | Put Cloud Armor in front (via a global HTTPS LB) for global rate limiting and WAF rules. |

### 6.3 Scaling roadmap

| Stage | Trigger | Changes (no rewrite needed) |
| --- | --- | --- |
| **Launch: 0–10k** | — | As deployed here. Single-zone Cloud SQL in staging, regional HA in prod. |
| **Growth: 10k–100k** | p95 feed latency > 150 ms, or DB CPU > 60% | Bigger Cloud SQL tier. Route `GET` reads to a **read replica** (Drizzle `withReplicas`). Add **Memorystore (Redis)** to cache each user's next 50 feed cards and the uid → user lookup. Global HTTPS Load Balancer + **Cloud Armor** + a custom domain. |
| **Scale: 100k–1M** | Job catalog > 100k, or matching quality matters more | Replace keyword skills with **embeddings** (Vertex AI text embeddings) stored in **pgvector** or **Vertex AI Vector Search**. Precompute per-user candidate sets in a **Cloud Run Job / Pub/Sub** pipeline when resumes or jobs change. Split the resume parser into its own Cloud Run service (more CPU and memory, scaled independently). |
| **Beyond** | Multi-region users / strict uptime SLOs | Cloud SQL cross-region replica for DR, multi-region Cloud Run behind the global LB, AlloyDB if write throughput demands it. |

### 6.4 Matching

The current matcher is deliberately simple and explainable. A dictionary extractor ([server/src/skills](../server/src/skills)) finds canonical skills in the resume text. The score is `40 + 59 × (job skills covered / job skills)` ([match-score.ts](../server/src/jobs/match-score.ts)), and Postgres orders by overlap. It sits behind `ResumesService.parse` and `JobsService.feed`, so an LLM extractor or embedding similarity can replace it without touching the API contract.

### 6.5 Job ingestion (next)

Jobs currently come from a seed file. In production, add a **Cloud Scheduler → Cloud Run Job** that pulls from ATS/job-board feeds (Greenhouse, Lever, partner XML). It should normalize skills with the same extractor, upsert on `external_id`, and set `closed_at` for removed postings. The `jobs` table and its indexes are already shaped for this.

---

## 7. Reliability

- **Health probes.** Cloud Run startup probe on `/readyz` (DB reachable) and liveness on `/healthz`. Uptime check and alert policies (API down, 5xx rate) are in Terraform.
- **Data protection.** Daily backups (14 retained) and point-in-time recovery. Regional HA failover in prod. Deletion protection on the instance and the prod service.
- **Zero-downtime deploys.** Migrations run as a Cloud Run Job before traffic shifts, so they must be **backward compatible** (expand → deploy → contract). Cloud Run keeps old revisions for instant rollback (`gcloud run services update-traffic --to-revisions`).
- **Graceful shutdown.** Shutdown hooks close the DB pool on SIGTERM.
- **Failure isolation.** Email provider outages only delay emails (queue retries); they never fail a swipe.
- **Structured logs.** JSON with Cloud Logging `severity`, so errors surface in Error Reporting.

## 8. Security and privacy

- **Authentication.** Firebase ID tokens are verified on every request, including revocation checks, and a verified email is required. In `production`, the env validation refuses to start with dev auth.
- **Authorization.** Every query is scoped by the authenticated `user_id`. Another user's resume returns 404, not 403.
- **Internal endpoints.** These accept only Google-signed OIDC tokens issued to the `greenlight-tasks` service account for the service URL audience.
- **Files.** The bucket uses uniform access, public access prevention, and soft delete. Uploads require a 10-minute signed URL bound to the content type and capped at 10 MB. Only PDF and DOCX are accepted.
- **Least privilege.** Separate service accounts for the runtime, task invoker, and deployer. GitHub deploys through Workload Identity Federation restricted to this repository. Secrets live only in Secret Manager.
- **Transport.** HTTPS only (Cloud Run). Cloud SQL accepts encrypted connections only, through the IAM-authorized connector.
- **Abuse.** Rate limits, input validation on every body and query (Zod), and HTML-escaped email templates.
- **Privacy.** Android backups are disabled (`allowBackup=false`). Self-service account deletion. Resume files are deleted with the account.

---

## 9. Android app and Google Play

### 9.1 Packaging

- `capacitor.config.ts`: `appId = com.greenlight.jobs`. **This can't be changed after the first Play upload**, so confirm it first.
- Capacitor 9 builds with **compileSdk/targetSdk 37** and minSdk 26, and needs **JDK 21**.
- Native integrations ([src/lib/native.ts](../src/lib/native.ts)):
  - The hardware back button closes the job sheet, then returns to the deck, then exits.
  - Apply links open in Chrome Custom Tabs (`@capacitor/browser`).
  - Status bar and splash screen plugins are configured.
- Release builds are minified with R8 and shrink resources. CI derives `versionCode` from the run number.

### 9.2 Release pipeline

1. Create an **upload key** (`android/keystore.properties.example` shows how) and enroll in **Play App Signing** (Google holds the app signing key).
2. Store the keystore (base64) and passwords as secrets in the GitHub `play` environment, along with a Play Console service account JSON (`PLAY_SERVICE_ACCOUNT_JSON`).
3. Push a tag `vX.Y.Z`. [.github/workflows/android-release.yml](../.github/workflows/android-release.yml) builds the web app, syncs Capacitor, builds a signed **AAB**, and uploads it with the R8 mapping file to the **internal** track. Promote to closed testing and then production from the Play Console, or rerun the workflow with another track.

### 9.3 Play Console checklist

- [ ] Google Play developer account. **New personal accounts must run a closed test with at least 12 testers for 14 days** before production access, so start this early.
- [ ] Confirm `appId`, app name, and icons. Generate adaptive icons and splash screens with `npx capacitor-assets generate` from a 1024×1024 source.
- [ ] **Privacy policy URL** covering resumes, email, and Firebase/SendGrid as processors.
- [ ] **Data safety form**: collects email address, resume files and parsed skills (personal info), and app interactions (swipes). Data is encrypted in transit and users can request deletion.
- [ ] **Account deletion**: in-app (calls `DELETE /me`) plus a public web URL that explains or performs deletion.
- [ ] Content rating questionnaire, target audience (18+ / adults), ads declaration (none).
- [ ] Store listing: short and full description, at least 2 phone screenshots, a 1024×500 feature graphic.
- [ ] Review the pre-launch report from the internal track before promoting.

---

## 10. Environments and delivery

| Environment | Where | Notes |
| --- | --- | --- |
| Local | `docker compose up -d` + `npm run start:dev` in `server/` | `AUTH_MODE=dev` (`Bearer dev:<uid>:<email>`), local file storage with signed dev URLs, in-process tasks, emails logged. |
| Staging | GCP project `greenlight-staging` | Scale to zero, zonal DB. Deployed automatically from `main`. |
| Prod | GCP project `greenlight-prod` | `min_instances=1`, regional HA DB, alerts. Requires approval in the GitHub `prod` environment. |

Pipelines:

- [ci.yml](../.github/workflows/ci.yml): web lint and build; server lint, unit tests, and e2e tests against Postgres; a check that migrations match the schema; terraform fmt and validate.
- [deploy-api.yml](../.github/workflows/deploy-api.yml): build image → Artifact Registry → migrate job → Cloud Run rollout, staging then prod.
- [android-release.yml](../.github/workflows/android-release.yml): signed AAB → Google Play.

### Bootstrapping a new environment

```bash
# once per environment
gcloud projects create greenlight-prod && gcloud billing projects link greenlight-prod --billing-account=XXXX
gcloud storage buckets create gs://greenlight-prod-tfstate --location=europe-west1 --project=greenlight-prod
firebase projects:addfirebase greenlight-prod       # then enable Email link + Google providers in Firebase Auth

cd infra/terraform
cp prod.tfvars.example prod.tfvars                   # edit values
terraform init -backend-config="bucket=greenlight-prod-tfstate" -backend-config="prefix=prod"
terraform apply -var-file=prod.tfvars

printf '%s' "$SENDGRID_KEY" | gcloud secrets versions add sendgrid-api-key --data-file=- --project greenlight-prod
# GitHub "prod" environment: vars GCP_PROJECT_ID, GCP_REGION; secrets GCP_WORKLOAD_IDENTITY_PROVIDER, GCP_DEPLOYER_SA (terraform outputs)
```

## 11. Cost estimate (≤ 10k users, prod, monthly, approximate)

| Item | Approx. |
| --- | --- |
| Cloud SQL `db-custom-1-3840`, regional HA, 20 GB SSD | $100–110 (about half of that if zonal) |
| Cloud Run, 1 warm instance with CPU only during requests, plus burst | $10–30 |
| Cloud Storage, Tasks, Scheduler, Secret Manager, Logging | < $10 |
| SendGrid (≈ 600k emails/month at full estimate) | $20–90, depending on plan |
| Firebase Auth (email link / Google) | $0 within the free tier |
| **Total** | **≈ $140–240 / month**. Staging is ~$40 (zonal DB, scales to zero). |

## 12. Status and next steps

Done in this repository:

- The backend scaffold is tested: unit tests, plus e2e tests against real Postgres covering upload → parse → feed → swipe → email → rewind → account deletion.
- Terraform for all GCP resources, and CI/CD workflows.
- The Capacitor Android project builds a debug APK and a release AAB.

Still to do before launch:

1. **Connect the frontend to the API.** The UI still uses local mock data. Add the Firebase JS SDK (email-link sign-in on the onboarding screen), and replace local state in `App.tsx` with calls to `/resumes`, `/jobs/feed`, `/swipes`, and `/matches`.
2. Add "Delete account" to the Profile screen, and publish the privacy policy and account-deletion web pages.
3. Replace the seed jobs with an ingestion pipeline (§6.5).
4. Configure SendGrid domain authentication (SPF/DKIM) for the sender domain.
5. Generate the app icon and splash assets, then go through the Play Console checklist (§9.3).
