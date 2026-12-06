# Greenlight API

NestJS 12 + Drizzle + PostgreSQL. Runs on Cloud Run. See [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) for the full design.

## Local development

```bash
docker compose up -d            # from the repo root: Postgres on :5432 (POSTGRES_PORT to change)
cp .env.example .env
npm install
npm run build
npm run db:migrate && npm run db:seed
npm run start:dev               # http://localhost:8080
```

Local mode uses `AUTH_MODE=dev`, so any request can authenticate with `Authorization: Bearer dev:<uid>:<email>`:

```bash
curl -H 'Authorization: Bearer dev:alice:alice@example.com' localhost:8080/me
```

Resume uploads go to `.local-storage/` through a signed `PUT /dev-storage/...` URL, tasks run in-process, and emails are logged instead of sent.

## Scripts

| Command | |
| --- | --- |
| `npm test` | Unit tests |
| `npm run test:e2e` | API tests against Postgres (`DATABASE_URL`) |
| `npm run lint` | oxlint (type-aware) |
| `npm run db:generate` | Generate a SQL migration after editing `src/db/schema.ts` |
| `npm run db:migrate` / `db:seed` | Apply migrations / upsert demo jobs (after `npm run build`) |

## Layout

```
src/
  auth/            Firebase token guard, internal OIDC guard, @Public / @CurrentUser
  config/          Zod-validated environment
  db/              Drizzle schema, migrate and seed entry points
  jobs/            Feed ranking and match score
  matches/         Matched / saved history
  notifications/   Application-link email (SendGrid or log)
  resumes/         Signed uploads, PDF/DOCX text extraction, parsing task
  skills/          Skill catalog and extractor
  storage/         GCS and local storage drivers
  swipes/          Swipe / rewind (idempotent, enqueues email)
  tasks/           Cloud Tasks / in-process queue, internal endpoints, sweeper
  users/           /me and account deletion
drizzle/           SQL migrations
seed/jobs.json     Demo jobs
```
