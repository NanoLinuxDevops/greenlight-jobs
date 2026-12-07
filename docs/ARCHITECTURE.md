# Greenlight — System Architecture

Greenlight is a swipe-to-apply job matching app. Users upload a resume, swipe through jobs ranked by how well they match it, and receive the direct application link by email when they swipe right.

This document describes a **local-first, cloud-portable** architecture. Today the whole system runs on **Docker Compose**, on a laptop or a single server. Every dependency is an open standard that has both a self-hosted container and several managed cloud equivalents. As the user base grows, moving to the cloud is a configuration change, not a rewrite. The document also covers the **Android app** published on Google Play and the path from launch (**up to 10k users**) to hundreds of thousands.

> **Status:** this is the target architecture. The server code still contains the earlier GCP/Firebase adapters. §12 lists the migration steps.

---

## 1. Goals and constraints

| Goal | Decision |
| --- | --- |
| No vendor lock-in | Build only on open protocols: **PostgreSQL, S3 API, SMTP, JWT/OIDC, OCI containers**. No Firebase or other proprietary SDKs in the core. |
| Run everything locally today | One `docker compose up` starts the full stack: API, worker, Postgres, MinIO (S3) and Mailpit (SMTP). Local behaves like production: real auth, a real queue, real emails (caught by Mailpit). |
| Move to the cloud with configuration only | A 12-factor app: every external endpoint and credential is an environment variable (§10.2). Swapping MinIO for GCS/S3, or local Postgres for Cloud SQL/RDS, changes env vars, not code (§10.3). |
| Ship to Google Play fast with the existing React UI | **Capacitor** wraps the Vite/React app as a native Android app (one codebase for web + Android). |
| Low ops burden for a small team | One container image with two roles (`api`, `worker`), and one database that also holds the job queue. |
| Handle 10k users cheaply, scale to 500k+ without re-architecture | Stateless API and workers that scale horizontally. All slow work runs in background jobs. Postgres is scaled vertically first, then with read replicas. |
| Never lose a "swipe right → email" | The match row and its email job are written in the **same Postgres transaction** (pg-boss), so every committed swipe has a queued email. Retries use backoff. |
| Protect personal data (resumes, emails) | Built-in passwordless auth with verified emails, a private bucket with presigned URLs, only the reverse proxy exposed publicly, and in-app account deletion (a Play requirement). |

---

## 2. System overview

```mermaid
flowchart LR
  subgraph Device["Android device"]
    APP["Greenlight app<br/>(React + Capacitor WebView)"]
  end

  subgraph Stack["Docker Compose today · same images on any cloud later"]
    PROXY["Caddy<br/>reverse proxy + auto HTTPS"]
    API["api<br/>NestJS REST + auth"]
    WORKER["worker<br/>same image · pg-boss jobs + cron"]
    PG[("PostgreSQL 17<br/>app data · sessions · job queue")]
    S3[("MinIO<br/>S3-compatible resume bucket")]
    MIG["migrate<br/>one-off container"]
  end

  SMTP["SMTP<br/>Mailpit locally · SES / Postmark / SendGrid in prod"]
  GOOGLE["Google Sign-In<br/>(optional, standard OIDC)"]
  INBOX["User inbox"]
  JOBSITE["Employer apply page"]

  APP -- "HTTPS + Greenlight JWT" --> PROXY --> API
  APP -- "PUT resume (presigned URL)" --> S3
  APP -. "optional ID token" .-> GOOGLE
  API --> PG
  API -- "presign, stat, delete" --> S3
  WORKER -- "fetch jobs (SKIP LOCKED)" --> PG
  WORKER -- "download & parse" --> S3
  WORKER -- "send email" --> SMTP --> INBOX
  INBOX -- "Apply ↗" --> JOBSITE
  MIG --> PG
```

### 2.1 Portability contract

Each concern is coded against an open standard behind a small interface in `server/src/`. The local implementation and the cloud implementation speak the same protocol.

| Concern | Standard / interface | Local (Compose) | Cloud options (config change) |
| --- | --- | --- | --- |
| Compute | OCI container image | `api` + `worker` containers | Cloud Run, AWS ECS/Fargate, Kubernetes (GKE/EKS/AKS), Fly.io |
| Database | PostgreSQL 17 (Drizzle ORM) | `postgres:17` | Cloud SQL, RDS/Aurora, Neon, CloudNativePG |
| Background jobs & cron | `TaskQueue` → **pg-boss** (queue stored in Postgres) | Same Postgres | Same, on managed Postgres. Later Redis/BullMQ, Pub/Sub or SQS behind `TaskQueue` if needed. |
| Object storage | `StorageService` → **S3 API** (`@aws-sdk/client-s3`) | MinIO | GCS (S3 interoperability), AWS S3, Cloudflare R2 |
| Email | `EmailSender` → **SMTP** (`nodemailer`) | Mailpit (web inbox) | Amazon SES, Postmark, SendGrid, Mailgun |
| Identity | Built-in auth module, **ES256 JWTs** + JWKS | Same | Same, or a self-hosted IdP (Zitadel, Keycloak). The API only verifies JWTs. |
| Secrets | Environment variables | `.env` file (not committed) | GCP Secret Manager, AWS Secrets Manager, Vault (injected as env vars) |
| TLS / ingress | Caddy | Not needed (`http://localhost`) | Caddy on a single server, or a cloud load balancer, ALB or Kubernetes ingress |
| Observability | JSON logs on stdout + **OpenTelemetry** | `docker compose logs`, optional Grafana LGTM container | Cloud Logging/Monitoring, Grafana Cloud, Datadog |
| Infra as code | Terraform | — | One module per provider (`infra/terraform/`) |

### Components

| Component | Technology | Responsibility |
| --- | --- | --- |
| Mobile app | React 19 + Vite + Tailwind + Framer Motion, packaged with **Capacitor 9** | UI, swipe physics, offline-tolerant local state, Android back button, Custom Tabs for apply links. Tokens are kept in Android Keystore-backed secure storage. |
| Identity | **Built-in auth module** (`server/src/auth`) | Passwordless email-code sign-in (the onboarding email field becomes the sign-in step) and optional Google sign-in. Issues short-lived access JWTs and rotating refresh tokens. Only verified emails get accounts, so application links never go to someone else's inbox. |
| API | **NestJS 12** container (`APP_ROLE=api`) | Stateless REST API: auth, resumes, feed, swipes, matches, account. |
| Worker | Same image (`APP_ROLE=worker`) running **pg-boss** | Jobs: `parse-resume` (PDF/DOCX → text → skills), `send-application-email`, `send-login-code`, `delete-user-files`. Cron: reconcile stuck matches, prune expired sessions and codes, job ingestion. Scales independently of the API. |
| Database | **PostgreSQL 17** via **Drizzle ORM** | Users, identities, sessions, resumes, jobs, swipes, matches, and the `pgboss` schema. |
| File storage | **S3 API** (MinIO locally) | Private resume bucket. Clients upload directly with presigned URLs, so files never pass through the API. |
| Email | **SMTP** | Login codes and branded "It's a match — Apply ↗" emails. Mailpit catches everything locally. |
| Reverse proxy | **Caddy** | Automatic HTTPS; the only public entry point in single-server deployments. |
| Delivery | **GitHub Actions** | CI, image build to a container registry, migrations, rollout, signed AAB upload to Google Play. |
| Infra as code | **Terraform** (`infra/terraform/`) | Cloud resources once the system moves off a single server (§6.3). |

---

## 3. Key flows

### 3.1 Sign in

```mermaid
sequenceDiagram
  autonumber
  participant U as App
  participant API as API
  participant DB as Postgres
  participant W as Worker
  participant M as SMTP

  U->>API: POST /auth/email/start {email}
  API->>DB: BEGIN; insert auth_code (hashed, 10 min); enqueue send-login-code; COMMIT
  API-->>U: 202 (same response whether or not the account exists)
  W->>DB: fetch job
  W->>M: send 6-digit code
  U->>API: POST /auth/email/verify {email, code}
  API->>DB: check hash · attempts ≤ 5 · not expired → consume
  API->>DB: upsert user (email verified) · create session
  API-->>U: {accessToken (JWT, 15 min), refreshToken (30 days)}
  Note over U,API: POST /auth/refresh rotates the refresh token.<br/>Reusing an old one revokes the whole session family.
```

Google sign-in is optional. The app gets a Google ID token from Android Credential Manager and sends it to `POST /auth/google`. The API verifies it against Google's public keys (issuer, audience = our client ID, `email_verified`), links it in `identities`, and issues the same Greenlight tokens. Google is just one OIDC provider; Apple or others plug in the same way.

### 3.2 Onboarding: upload resume, get matched

```mermaid
sequenceDiagram
  autonumber
  participant U as App
  participant API as API
  participant S3 as Object storage (S3 API)
  participant DB as Postgres
  participant W as Worker

  U->>API: POST /resumes {fileName, contentType, sizeBytes}
  API->>DB: insert resume (pending_upload)
  API-->>U: {resume, upload: {url, headers}}
  U->>S3: PUT file (presigned URL, 10 min)
  U->>API: POST /resumes/:id/complete
  API->>S3: HEAD object (exists, ≤ 10 MB, content type)
  API->>DB: BEGIN; status = uploaded; enqueue parse-resume; COMMIT
  W->>S3: GET object
  W->>W: extract text (unpdf / mammoth) → skills
  W->>DB: status = parsed, skills
  loop Progress bar
    U->>API: GET /resumes/:id
  end
  U->>API: GET /jobs/feed
  API->>DB: unswiped open jobs ranked by skill overlap
  API-->>U: cards with matchScore
```

The onboarding progress bar ("Matching your resume to open roles…") is driven by polling `GET /resumes/:id` until `status = parsed`.

### 3.3 Swipe right: match and email the application link

```mermaid
sequenceDiagram
  autonumber
  participant U as App
  participant API as API
  participant DB as Postgres
  participant W as Worker
  participant M as SMTP

  U->>API: POST /swipes {jobId, direction: right}
  API->>DB: BEGIN; upsert swipe; insert match (email_status = pending); enqueue send-application-email {matchId}; COMMIT
  API-->>U: 201 {matchId} → "Match! Application link sent to your email."
  W->>DB: fetch job (FOR UPDATE SKIP LOCKED)
  W->>DB: claim: UPDATE … SET email_status = sending WHERE status IN (pending, failed) RETURNING
  W->>M: send email
  W->>DB: email_status = sent
  Note over W,DB: Failure → pg-boss retries with exponential backoff (10 attempts)
  Note over W,DB: Reconcile cron (every 10 min) re-enqueues matches stuck in pending/sending
```

Guarantees:

- **Idempotent swipes.** `(user_id, job_id)` is the swipe primary key, so client retries never double-match or double-email.
- **No lost emails.** The swipe, the match and the email job commit atomically, so a match can never exist without a queued job. A conditional "claim" update stops concurrent or duplicate deliveries from sending twice. The only duplicate window is a crash between the SMTP server accepting the message and the `sent` update.
- **Rewind** (`DELETE /swipes/:jobId`) removes the swipe and the match. If the email hasn't gone out yet it never will, because the claim finds no row.

### 3.4 Account deletion (Google Play requirement)

`DELETE /me` deletes the user's rows in one transaction (identities, sessions, resumes, swipes and matches cascade). It also enqueues `delete-user-files`, which removes the resume objects from storage and retries on failure. No third-party identity provider holds a copy of the account. The same endpoint backs the in-app "Delete account" action and the web deletion page you list in the Play Console.

---

## 4. Data model

```mermaid
erDiagram
  users ||--o{ identities : "signs in with"
  users ||--o{ sessions : has
  users ||--o{ resumes : uploads
  users ||--o{ swipes : makes
  users ||--o{ matches : has
  jobs  ||--o{ swipes : receives
  jobs  ||--o{ matches : "matched in"

  users {
    uuid id PK
    citext email UK
    timestamptz email_verified_at
  }
  identities {
    uuid user_id FK
    text provider "email|google"
    text subject "unique per provider"
  }
  sessions {
    uuid id PK
    uuid user_id FK
    uuid family_id
    text refresh_token_hash UK
    timestamptz expires_at
    timestamptz revoked_at
  }
  auth_codes {
    uuid id PK
    citext email
    text code_hash
    int attempts
    timestamptz expires_at
    timestamptz consumed_at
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

Indexes cover every hot path: feed exclusion (`swipes` PK), ranking (`jobs.skill_keys` GIN plus a partial index on open jobs), history lists (`(user_id, created_at desc)`), the reconcile cron (partial index on unsent matches), token refresh (`sessions.refresh_token_hash`), and login-code rate limits (`auth_codes (email, created_at)`). A nightly cron prunes expired codes and sessions. pg-boss creates and migrates its own `pgboss` schema. The application schema lives in [server/src/db/schema.ts](../server/src/db/schema.ts). Migrations are generated SQL in [server/drizzle/](../server/drizzle/).

---

## 5. API

Every route except health checks, `/auth/*` and `/.well-known/jwks.json` requires `Authorization: Bearer <Greenlight access token>`.

| Method & path | Purpose |
| --- | --- |
| `GET /healthz`, `GET /readyz` | Liveness / readiness (database and storage reachable). Public. |
| `POST /auth/email/start` · `POST /auth/email/verify` | Request and redeem a 6-digit email code. Verify returns access and refresh tokens. |
| `POST /auth/google` | Exchange a Google ID token for Greenlight tokens (optional). |
| `POST /auth/refresh` · `POST /auth/logout` | Rotate the refresh token · revoke the session. |
| `GET /.well-known/jwks.json` | Public signing keys, so other services can verify tokens later. |
| `GET /me` · `DELETE /me` | Current user · delete account and all data. |
| `POST /resumes` | Create a resume record and get a signed upload URL. |
| `POST /resumes/:id/complete` | Confirm the upload and start parsing. |
| `GET /resumes/:id` · `GET /resumes/current` | Parsing status and extracted skills. |
| `GET /jobs/feed?limit=20` | Ranked, unswiped jobs. Returns `409 RESUME_REQUIRED` or `409 RESUME_PROCESSING` when there's nothing to match against yet. |
| `GET /jobs/:id` | Job detail with match score. |
| `POST /swipes` `{jobId, direction: right\|left\|save}` | Record a decision. `right` creates a match and emails the link. A saved job can later become `right` or `left`. |
| `DELETE /swipes/:jobId` | Rewind. |
| `GET /matches?before=&limit=` · `GET /saved` | History lists with keyset pagination. |

There are no internal HTTP endpoints. Workers pull jobs from Postgres, so nothing needs to call into the API.

---

## 6. Scalability

### 6.1 Capacity at launch (≤ 10k users)

Assume 30% daily actives (3k DAU), 60 swipes and 10 sessions per user per day, and peaks of 5× the average:

| Metric | Estimate | Headroom |
| --- | --- | --- |
| API requests | ~250k/day → ~3 req/s average, ~15 req/s peak | One API container serves several hundred req/s for these I/O-bound endpoints. |
| Swipes written | ~180k/day | Single-row PK inserts; trivial for Postgres. |
| Emails | ~20k/day (≈1 in 9 swipes is right) | pg-boss handles thousands of jobs/s on modest Postgres. The email queue is rate-limited to the provider plan (e.g. 20/s = 1.7M/day). |
| Resume parses | A few hundred per day, CPU-bound for 100–500 ms each | Parsing runs in the worker container with capped concurrency, so it never affects API latency. |
| Data | < 5 GB in Postgres, ~2 GB of resumes | The full stack fits on one 4 vCPU / 8 GB server. |

### 6.2 What scales how

| Layer | Mechanism | Limits / knobs |
| --- | --- | --- |
| API | Stateless containers. Add replicas (`docker compose up --scale api=N` behind Caddy today, autoscaling on Cloud Run / ECS / Kubernetes later). | Keep `(api + worker replicas) × DB_POOL_MAX` ≤ ~80% of Postgres `max_connections`. Add PgBouncer beyond that. |
| Workers | Independent replicas. pg-boss fetches with `FOR UPDATE SKIP LOCKED`, so two workers never take the same job. | Per-queue concurrency and rate limits. Move to Redis/BullMQ or a cloud queue behind `TaskQueue` only if queue load starts to hurt the database. |
| Uploads | Direct-to-bucket presigned URLs. | Effectively unlimited; the API only signs. |
| Feed query | Overlap ranking runs in Postgres with the GIN index; only `limit` rows are returned. | Fine to ~50k open jobs. Beyond that, see the roadmap. |
| Database | Vertical scaling first (4–8 vCPU handles hundreds of thousands of users), with `pg_stat_statements` to find hot queries. | Managed Postgres with read replicas next (Drizzle `withReplicas`). |
| Abuse | Throttling: 300 req/min/IP, 60 swipes/min, 5 login codes/hour/email. | With more than one API replica, move throttler storage to Redis. Add a WAF/CDN (Cloudflare, Cloud Armor, AWS WAF) when moving to the cloud. |

### 6.3 Scaling roadmap

| Stage | Trigger | Changes (no rewrite needed) |
| --- | --- | --- |
| **Local / dev** | — | Docker Compose on a laptop. |
| **Launch: 0–10k** | Going live | The same Compose stack on one server (any VPS or cloud VM), with Caddy for HTTPS and off-site backups (§7). You can also skip straight to the Growth setup; the code is identical. |
| **Growth: 10k–100k** | p95 feed latency > 150 ms, DB CPU > 60%, or a need for HA | Move to managed services by changing env vars (§10.3): Postgres → Cloud SQL/RDS with HA and a read replica; MinIO → GCS/S3; SMTP → SES/Postmark; containers → Cloud Run/ECS with autoscaling (api and worker as separate services). Add **Redis** for the feed cache and shared rate limits, plus a CDN/WAF and a custom domain. |
| **Scale: 100k–1M** | Job catalog > 100k, or matching quality matters more | Replace keyword skills with **embeddings** stored in **pgvector** (available on every managed Postgres and when self-hosted). Use an embeddings API or a self-hosted model in its own worker. Precompute per-user candidate sets in workers when resumes or jobs change. Run a dedicated parser worker pool. Adopt Kubernetes if the number of services grows. |
| **Beyond** | Multi-region users / strict uptime SLOs | Cross-region Postgres replica for DR, multi-region containers behind a global load balancer, partitioning of hot tables. |

### 6.4 Matching

The current matcher is deliberately simple and explainable. A dictionary extractor ([server/src/skills](../server/src/skills)) finds canonical skills in the resume text. The score is `40 + 59 × (job skills covered / job skills)` ([match-score.ts](../server/src/jobs/match-score.ts)), and Postgres orders by overlap. It sits behind `ResumesService.parse` and `JobsService.feed`, so an LLM extractor or embedding similarity can replace it without touching the API contract.

### 6.5 Job ingestion (next)

Jobs currently come from a seed file. In production, add a **pg-boss cron job** in the worker that pulls from ATS/job-board feeds (Greenhouse, Lever, partner XML). It should normalize skills with the same extractor, upsert on `external_id`, and set `closed_at` for removed postings. The `jobs` table and its indexes are already shaped for this.

---

## 7. Reliability

- **Health probes.** `/healthz` for liveness and `/readyz` (database and storage reachable) for readiness. Compose healthchecks use them today; Cloud Run, ECS or Kubernetes probes use the same endpoints later. An external uptime check alerts on `/healthz`.
- **Data protection.** Self-hosted: continuous WAL archiving plus nightly base backups with **WAL-G** or **pgBackRest** to an off-site S3 bucket (point-in-time recovery), MinIO bucket versioning, and a monthly restore test. Managed: provider backups, PITR and regional HA.
- **Zero-downtime deploys.** Migrations run as a one-off `migrate` container before new containers take traffic, so they must be **backward compatible** (expand → deploy → contract). Roll back by redeploying the previous image tag.
- **Graceful shutdown.** On SIGTERM the API stops accepting requests, workers stop fetching and finish in-flight jobs (`boss.stop({ graceful: true })`), and the DB pool closes.
- **Failure isolation.** Email provider outages only delay emails (job retries); they never fail a swipe. Parsing runs in the worker, so a heavy resume can't slow the API.
- **Structured logs and tracing.** JSON logs on stdout plus OpenTelemetry traces and metrics, exportable to any backend.

## 8. Security and privacy

- **Authentication.** Access tokens are ES256 JWTs valid for 15 minutes, with a `kid` header so signing keys can rotate; the private key comes from a secret. Refresh tokens are random 256-bit values stored only as hashes and rotated on every use; reusing an old one revokes the whole session family. Login codes are 6 digits, stored as HMAC hashes, valid for 10 minutes, limited to 5 attempts, and rate-limited per email and IP. In `production`, the env validation refuses to start with dev auth.
- **Authorization.** Every query is scoped by the authenticated `user_id`. Another user's resume returns 404, not 403.
- **No internal endpoints.** Workers pull background work from Postgres, so there's no inbound task API to protect.
- **Files.** Private bucket with no public access. Presigned upload URLs are valid for 10 minutes and bound to the content type. On `/complete` the API re-checks size and type with `HEAD`, and deletes anything over 10 MB. Only PDF and DOCX are accepted.
- **Least privilege.** Separate Postgres roles for the app (data access only) and migrations (schema changes). Storage credentials are scoped to the one bucket. Deploy credentials are separate. In the cloud, use workload identity instead of long-lived keys.
- **Network and transport.** In single-server deploys only Caddy publishes ports (80/443); Postgres, MinIO and the worker stay on the internal Docker network. HTTPS everywhere, and TLS for database connections that leave the host.
- **Device.** Tokens are kept in Android Keystore-backed secure storage, never in `localStorage`.
- **Abuse.** Rate limits, input validation on every body and query (Zod), and HTML-escaped email templates.
- **Privacy.** Android backups are disabled (`allowBackup=false`). Self-service account deletion. Resume files are deleted with the account, and no third-party identity provider keeps user data.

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
- [ ] **Privacy policy URL** covering resumes and email, and naming your hosting and email providers as processors.
- [ ] **Data safety form**: collects email address, resume files and parsed skills (personal info), and app interactions (swipes). Data is encrypted in transit and users can request deletion.
- [ ] **Account deletion**: in-app (calls `DELETE /me`) plus a public web URL that explains or performs deletion.
- [ ] Content rating questionnaire, target audience (18+ / adults), ads declaration (none).
- [ ] Store listing: short and full description, at least 2 phone screenshots, a 1024×500 feature graphic.
- [ ] Review the pre-launch report from the internal track before promoting.

---

## 10. Environments and delivery

### 10.1 Environments

| Environment | Where | Notes |
| --- | --- | --- |
| Local | `docker compose up -d` (Postgres, MinIO, Mailpit) + `npm run start:dev` in `server/` | API and worker in one process (`APP_ROLE=all`). The real sign-in flow works: login codes arrive in Mailpit at `http://localhost:8025`. MinIO console at `http://localhost:9001`. `AUTH_MODE=dev` tokens remain for automated tests only. |
| Staging | A single server running the production Compose file, or a small cloud project | Deployed automatically from `main`. |
| Prod | A single server at launch; managed cloud services from the Growth stage (§6.3) | Requires approval in the GitHub `prod` environment. |

### 10.2 Configuration contract

The same image runs everywhere; only these variables change.

| Variable | Purpose | Local value |
| --- | --- | --- |
| `APP_ROLE` | `api`, `worker` or `all` | `all` |
| `DATABASE_URL` | Postgres connection | `postgres://greenlight:greenlight@localhost:5432/greenlight` |
| `S3_ENDPOINT` · `S3_REGION` · `S3_BUCKET` | Object storage | `http://localhost:9000` · `us-east-1` · `resumes` |
| `S3_ACCESS_KEY_ID` · `S3_SECRET_ACCESS_KEY` · `S3_FORCE_PATH_STYLE` | Storage credentials | MinIO dev keys · `true` |
| `SMTP_URL` · `MAIL_FROM` | Outgoing email | `smtp://localhost:1025` · `Greenlight <no-reply@localhost>` |
| `JWT_PRIVATE_KEY` · `JWT_KEY_ID` | Token signing key (PEM) and its `kid` | Generated dev key |
| `AUTH_CODE_PEPPER` | HMAC secret for login codes | Random dev value |
| `GOOGLE_CLIENT_ID` | Enables Google sign-in (optional) | Empty |

### 10.3 Moving to the cloud

| Component | Local | GCP | AWS |
| --- | --- | --- | --- |
| Containers | Compose | Cloud Run: `api` service + `worker` service (always-on CPU, `min_instances=1`) | ECS Fargate services |
| `DATABASE_URL` | Local Postgres | Cloud SQL | RDS |
| `S3_*` | MinIO | GCS through S3 interoperability (HMAC keys) | S3 (leave `S3_ENDPOINT` unset) |
| `SMTP_URL` | Mailpit | SendGrid / Postmark SMTP | Amazon SES SMTP |
| Secrets | `.env` | Secret Manager → env vars | Secrets Manager → env vars |
| Data move | — | `pg_dump` / `pg_restore` (or logical replication for zero downtime), `rclone sync` MinIO → bucket | Same |

### 10.4 Pipelines

- [ci.yml](../.github/workflows/ci.yml): web lint and build; server lint, unit tests, and e2e tests against the Compose services (Postgres, MinIO, Mailpit); a check that migrations match the schema; terraform fmt and validate.
- [deploy-api.yml](../.github/workflows/deploy-api.yml): build image → container registry (GHCR or the cloud's registry) → run `migrate` → roll out `api` and `worker`, staging then prod. Only the rollout step is target-specific.
- [android-release.yml](../.github/workflows/android-release.yml): signed AAB → Google Play.

### 10.5 Local bootstrap

```bash
docker compose up -d                 # postgres, minio (+ bucket init), mailpit
cd server
cp .env.example .env
npm ci
npm run build && npm run db:migrate && npm run db:seed
npm run start:dev                    # API + worker (APP_ROLE=all)
```

## 11. Cost estimate (≤ 10k users, monthly, approximate)

| Setup | Approx. |
| --- | --- |
| Local development | $0 |
| Single server running the full Compose stack (4 vCPU / 8 GB) | $15–60, depending on provider |
| Off-site backup storage (WAL, base backups, resume copies) | < $5 |
| Email provider (≈ 600k emails/month at full estimate) | $20–90, depending on plan |
| **Launch total (self-hosted)** | **≈ $40–155 / month** |
| Managed cloud at the Growth stage (HA Postgres ~$100, containers $10–40, storage and logs < $10, plus email) | **≈ $140–250 / month** at 10k users, growing with usage |

Identity costs nothing at any scale because it's built in.

## 12. Status and next steps

Done in this repository:

- The backend scaffold is tested: unit tests, plus e2e tests against real Postgres covering upload → parse → feed → swipe → email → rewind → account deletion.
- Storage, queue and email already sit behind interfaces (`StorageService`, `TaskQueue`, `EmailSender`), so the migration below replaces adapters, not business logic.
- Terraform for GCP and CI/CD workflows (to be updated for this architecture).
- The Capacitor Android project builds a debug APK and a release AAB.

Migration to this architecture:

1. **Auth module.** Email-code sign-in, ES256 JWTs, refresh sessions, optional Google. Schema changes: add `identities`, `sessions`, `auth_codes`; replace `users.firebase_uid`. Remove `firebase-admin`.
2. **pg-boss.** Replace the Cloud Tasks and in-process queues, the internal task controller and the sweeper. Add `APP_ROLE` and transactional enqueue. Remove `@google-cloud/tasks` and `google-auth-library`.
3. **S3 storage adapter.** Replace the GCS and local-disk adapters. Remove `@google-cloud/storage`.
4. **SMTP email sender** (`nodemailer`).
5. **Local stack and tooling.** Add MinIO, a bucket-init container and Mailpit to `docker-compose.yml`. Update `.env.example`, e2e tests, CI, the deploy workflow and Terraform.

Still to do before launch:

1. **Connect the frontend to the API.** The UI still uses local mock data. Add the email → code sign-in step to onboarding and an API client with token refresh, then replace local state in `App.tsx` with calls to `/resumes`, `/jobs/feed`, `/swipes`, and `/matches`.
2. Add "Delete account" to the Profile screen, and publish the privacy policy and account-deletion web pages.
3. Replace the seed jobs with an ingestion pipeline (§6.5).
4. Choose an email provider and configure SPF, DKIM and DMARC for the sender domain.
5. Production server: Caddy, backups with a tested restore, and uptime alerts.
6. Generate the app icon and splash assets, then go through the Play Console checklist (§9.3).
