# Atelier — AI Virtual Staging

Monorepo for an AI virtual-staging product. People upload a photo of an empty room. The API stores it, reserves credits, and a background worker asks Gemini to stage the room while keeping the walls, windows, doors, ceiling, floor, and camera angle. A React Native app and a web admin console talk to the same NestJS API.

The Gemini API key lives only on the API. The mobile app reads `EXPO_PUBLIC_API_URL` and never sees the key.

## Layout

- `apps/api` — NestJS REST API, Prisma, BullMQ worker
- `apps/admin` — Vite + React admin console
- `apps/mobile` — Expo app (Expo Router)
- `docker-compose.yml` — Postgres 16, Redis 7, and an optional API container
- `apps/api/.env.example` — every API variable, with obvious dev placeholders

## Prerequisites

- Node.js 22 or newer
- pnpm 10 (`corepack enable && corepack prepare pnpm@10.33.4 --activate`)
- PostgreSQL 16 and Redis 7

Docker Compose is the intended way to run Postgres and Redis. This machine did not have a Docker binary, so Postgres 16 and Redis 7 were installed with apt and started by hand. Either path works. The API refuses to boot until both accept connections.

## Install

```bash
cd /agent
pnpm install
```

`pnpm-workspace.yaml` includes `apps/*`. Root `package.json` allows the Prisma, bcrypt, and sharp build scripts. Do not skip those or image processing and the query client will fail.

## Environment

```bash
cp apps/api/.env.example apps/api/.env
cp apps/admin/.env.example apps/admin/.env
cp apps/mobile/.env.example apps/mobile/.env
```

`.env` files are gitignored. `.env.example` files are not, and they contain placeholders such as `dev-only-change-me-jwt-secret`, not production secrets.

### API (`apps/api/.env`)

| Variable | Dev value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `development` | `test` is only for Jest. It is the only mode that may use the mock image provider. |
| `PORT` | `5000` | |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/virtual_staging` | Compose uses host `postgres` instead of `localhost`. |
| `JWT_SECRET` | `dev-only-change-me-jwt-secret` | Replace before any shared deployment. Minimum 16 characters. |
| `JWT_REFRESH_SECRET` | `dev-only-change-me-jwt-refresh-secret` | Separate from the access secret. |
| `GEMINI_API_KEY` | empty | Server only. Leave empty until you have a key. Generations then fail after the credit hold is released. |
| `GEMINI_IMAGE_MODEL` | `gemini-2.5-flash-image` | Must be an image model. Text models are rejected. |
| `REDIS_HOST` | `localhost` | Compose service name is `redis`. |
| `REDIS_PORT` | `6379` | |
| `UPLOAD_DIR` | `./uploads` | Local disk driver. Unique names, Sharp compression, SHA-256 of the original. |
| `MAX_UPLOAD_SIZE_MB` | `20` | A plan can impose a lower cap. |

Optional variables already listed in `apps/api/.env.example`:

- `JWT_ACCESS_TTL_SECONDS` (900), `JWT_REFRESH_TTL_SECONDS` (2592000), `BCRYPT_ROUNDS` (12)
- `WORKER_ENABLED` (true). HTTP returns as soon as the job is queued.
- `STORAGE_DRIVER` (`local` or `s3`). S3/R2 needs `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
- `CORS_ORIGIN` — comma-separated. Default `http://localhost:5173,http://127.0.0.1:5173`.
- `PUBLIC_APP_URL`, `GEMINI_TIMEOUT_MS` (120000), `GEMINI_API_REVISION` (`2026-05-20`)

Admin and mobile:

- `apps/admin/.env` — `VITE_API_URL=http://localhost:5000/api/v1`
- `apps/mobile/.env` — `EXPO_PUBLIC_API_URL=http://localhost:5000/api/v1`

A phone cannot use `localhost` for the API. Point `EXPO_PUBLIC_API_URL` at the machine's LAN address and add that origin to `CORS_ORIGIN` only if a browser client needs it. The native app is not subject to browser CORS.

### Gemini model

Checked against the Interactions API model enum on 30 Nov 2026 (Asia/Karachi):

https://aistudio.google.com/api-reference/interactions-api/create-interaction

`gemini-2.5-flash-image` is documented there as the native image model and is the default. The same enum also lists `gemini-3.1-flash-lite-image`, `gemini-3-pro-image`, `nano-banana-pro-preview`, `gemini-3.1-flash-image`, and `gemini-nano-banana-2.1`. Those are accepted if you set `GEMINI_IMAGE_MODEL`. They are not the default.

Text-only ids (`gemini-2.5-flash`, `gemini-2.5-pro`, and the other ids in `apps/api/src/ai/image-models.ts`) throw at startup and again before a provider call. The API does not fall back to a text model. An unknown id that does not look like an image model throws the same class of error. A 404 or model error from Gemini becomes `GEMINI_MODEL_UNAVAILABLE` with the model id in the message. No image bytes becomes `GEMINI_NO_IMAGE`.

The request is `POST https://generativelanguage.googleapis.com/v1beta/interactions` with `x-goog-api-key` and `Api-Revision: 2026-05-20`. Quality maps to image size: STANDARD 1K, HIGH 2K, ULTRA 4K. The parser reads inline image bytes from Interactions `steps[].content[]`, `output_image.data`, and the legacy `inlineData` / `inline_data` shapes. Thought parts and URI-only images are ignored.

Put the key in `apps/api/.env` as `GEMINI_API_KEY`. Restart the API. Do not put it in the Expo env.

## Database and Redis

### Docker (when `docker` is installed)

```bash
docker compose up -d postgres redis
```

Postgres is healthy when `pg_isready` succeeds. Redis is healthy when `redis-cli ping` prints `PONG`. The `api` service in Compose waits for both. `docker compose up --build api` builds `apps/api/Dockerfile` and runs the API after the healthchecks. On this machine `docker` was not installed, so that command was not run.

### This machine (no Docker)

```bash
sudo pg_ctlcluster 16 main start
redis-server --daemonize yes --bind 127.0.0.1 --port 6379
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';"
sudo -u postgres psql -c "SELECT 1 FROM pg_database WHERE datname = 'virtual_staging'" | grep -q 1 || sudo -u postgres createdb virtual_staging
sudo -u postgres psql -c "SELECT 1 FROM pg_database WHERE datname = 'virtual_staging_test'" | grep -q 1 || sudo -u postgres createdb virtual_staging_test
```

`systemd` start was denied by `policy-rc.d` here, which is why the services were started directly. Confirm:

```bash
pg_isready -h localhost -p 5432
redis-cli ping
```

## Migrate, generate, seed

From the repo root:

```bash
pnpm --filter @vs/api prisma:generate
pnpm --filter @vs/api exec prisma migrate deploy
pnpm prisma:seed
```

`prisma migrate dev` is `pnpm prisma:migrate` (same filter). Use `migrate deploy` when you only want to apply the existing migration `apps/api/prisma/migrations/20261130191953_init`.

Seed creates the four plans and, outside production, one admin:

- Email: `admin@virtualstaging.local`
- Password: `Admin123!`

That password is for local development only. Change it after the first login (`PATCH /api/v1/users/me/password` or the admin user screen). Seed does not create this user when `NODE_ENV=production` unless `ALLOW_DEV_SEED=true`.

Plans:

| Code | Monthly credits | Max upload | Qualities | Concurrent jobs | Variations | Price |
| --- | --- | --- | --- | --- | --- | --- |
| FREE | 10 | 5 MB | STANDARD | 1 | 1 | $0 |
| STARTER | 100 | 10 MB | STANDARD, HIGH | 2 | 2 | $29 |
| PROFESSIONAL | 500 | 15 MB | STANDARD, HIGH, ULTRA | 5 | 4 | $99 |
| AGENCY | 2000 | 20 MB | STANDARD, HIGH, ULTRA | 10 | 4 | $299 |

Signup grants FREE and 10 credits. Assigning a paid plan records a `Payment` with status `PENDING` and provider `manual`. Nothing is charged. Stripe is not connected.

Credit costs per variation: STANDARD 1, HIGH 2, ULTRA 4. The wallet moves `balance` to `reserved` before the worker runs, captures the reservation on success, and releases it on failure or cancel. The same idempotency key does not charge twice.

## Run the API

```bash
pnpm dev:api
```

Production build:

```bash
pnpm build:api
pnpm start:api
```

- Health: http://localhost:5000/api/v1/health — checks Postgres and Redis
- Swagger: http://localhost:5000/api/docs
- Prefix: `/api/v1`
- Envelope: `{ success, data, error: { code, message, details } }`

Verified on this machine with `NODE_ENV=development` and no Gemini key: health reported database and Redis up, Swagger returned 200, admin login worked, a non-admin received 403 on `/api/v1/admin/analytics`, signup created a wallet with balance 10, a JPEG upload was stored, and a generation was queued with provider `gemini` and model `gemini-2.5-flash-image`. The worker then failed with `GEMINI_API_KEY is not set` and the ledger showed GRANT 10, RESERVE 1, RELEASE 1. Repeating the same idempotency key returned the same job. No mock image was returned.

Do not start the API with `NODE_ENV=test`. That is the only mode where the mock provider is allowed, and it would persist generated placeholders as if they were model output.

## Run the admin console

```bash
pnpm dev:admin
```

Open http://localhost:5173 or http://127.0.0.1:5173 and sign in as `admin@virtualstaging.local` / `Admin123!`.

Verified in headless Chrome against the running API: sign-in, studio overview (users, subscriptions, generations, failures), user list, plan list (including AGENCY), and generation history for the failed live job.

If the login page says `VITE_API_URL` is missing, the dev server was started without `apps/admin/.env`. Copy the example and restart Vite.

## Run the mobile app

```bash
pnpm dev:mobile
```

That is `expo start` in `apps/mobile`. Expo Go or a simulator is required to open the UI. This environment did not attach a device or simulator, so the screens were typechecked and linted, not clicked through.

Screens: splash, onboarding, login, register, forgot password, reset password, dashboard, upload, room type, style, custom instructions, generation progress, before/after result, preview, projects, history, credits, plans, profile, settings.

Room types: Living Room, Bedroom, Kitchen, Dining Room, Bathroom, Office, Studio Apartment, Empty Property, Other.

Styles: Modern Luxury, Scandinavian, Minimalist, Japandi, Contemporary, Modern Classic, Industrial, Traditional, Bohemian, Coastal.

## Tests

```bash
pnpm test
```

That creates `virtual_staging_test` if needed, runs `prisma migrate deploy` against it, and runs Jest in band. Stop any API process whose worker is attached to the same Redis first. The test queue name is shared with the dev worker, and a live worker can steal test jobs.

Jest uses the mock provider. A separate suite calls Gemini only when `GEMINI_API_KEY` is set; otherwise it is skipped.

Also:

```bash
pnpm typecheck
pnpm lint
```

## What the product does

Auth: register, login, logout, refresh rotation with reuse detection, forgot/reset password, email verification token plus `POST` and `GET /api/v1/auth/verify-email`. In development the mailer logs the link. There is no SMTP server. bcrypt hashes passwords. Profile get/update, password change, and soft delete are on `/api/v1/users/me`.

Staging: upload (jpeg, png, webp, min edge 256, max edge 8000, size limited by the plan and `MAX_UPLOAD_SIZE_MB`), project, room type, style, quality, instructions, variation count. `POST /api/v1/generations` reserves credits and enqueues BullMQ. Statuses: `UPLOADED`, `QUEUED`, `ANALYZING`, `GENERATING`, `VALIDATING`, `COMPLETED`, `FAILED`, `CANCELLED`. The worker validates the model output with Sharp, stores it, and captures credits. Failures and cancels release the hold. Retries do not double-charge. Cancel and regenerate are implemented. Originals and results are downloaded through authenticated content routes.

Projects: create, list, get, update, soft delete, multiple uploads and generations.

Credits: wallet, transaction history, reserve, capture, release, adjustment, idempotency keys, row locks.

Admin (`Role.ADMIN`): analytics, users, disable, plan assignment, credit adjustment, plan edit, generation history, payments list, Gemini model override, maintenance mode, audit log. Maintenance mode returns 503 for new generations.

## Troubleshooting

- API exits on boot: Postgres or Redis is down, `DATABASE_URL` is wrong, or `GEMINI_IMAGE_MODEL` is a text model.
- `GEMINI_NOT_CONFIGURED`: set `GEMINI_API_KEY` in `apps/api/.env` and restart. The mobile app cannot fix this.
- `GEMINI_MODEL_UNAVAILABLE`: the id is not an image model for this key. Keep `gemini-2.5-flash-image` unless you have confirmed another id from the Interactions API docs.
- Upload 413 or validation error: file type, dimensions, or the plan's max megabytes.
- `EMAIL_NOT_VERIFIED` on create generation: open the verify link printed in the API log, or `POST /api/v1/auth/verify-email` with the token.
- Admin "Failed to fetch": the API is down, or the browser origin is missing from `CORS_ORIGIN`. Include both `localhost` and `127.0.0.1` if Vite is opened on either host.
- Admin blank page with a missing `VITE_API_URL` error: copy `apps/admin/.env.example` and restart `pnpm dev:admin`.
- Port 5432 already taken: stop the other Postgres or change the Compose host port and `DATABASE_URL` together.
- Tests hang or jobs vanish: a dev API worker is consuming the same Redis. Stop it, then `pnpm test`.

## Production notes

- Generate new `JWT_SECRET` and `JWT_REFRESH_SECRET`. Do not ship the dev placeholders.
- Change `Admin123!` immediately. Do not set `ALLOW_DEV_SEED=true` in production.
- Set `NODE_ENV=production`. Never set `NODE_ENV=test` on a server that users can reach.
- Keep `GEMINI_API_KEY` on the API only. Do not prefix it with `EXPO_PUBLIC_` or `VITE_`.
- Put uploads on S3 or R2 (`STORAGE_DRIVER=s3`) and serve downloads through the API or signed URLs. Local disk is single-node.
- Set `CORS_ORIGIN` to the real admin origin. Terminate TLS in front of the API.
- Run one or more worker processes with `WORKER_ENABLED=true` and Redis that outlives a single request.
- Stripe is not implemented. Plan changes write a pending `Payment` row and do not collect money.
- Email verification and password reset only log messages until a real mailer replaces `LoggingMailer`.
