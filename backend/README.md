o# VoiceFlow Backend

Express 5 + PostgreSQL + Prisma. Places outbound calls through Twilio; Sarvam AI generates the agent's replies.

## Setup

```bash
docker compose up -d            # from the project root: Postgres on localhost:5433, db "vflow"
cp .env.example .env            # then set secrets
npm install
npm run db:generate
npm run db:push
npm run db:seed
npm run dev
```

### Environment (`backend/.env`)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/vflow` with docker-compose |
| `JWT_SECRET` | Secret (also the fallback encryption key) |
| `ENCRYPTION_KEY` | Encrypts Sarvam/Twilio credentials (AES-256-GCM). **Don't change after saving keys** or re-enter them. |
| `PORT` | Default 4000 |
| `FRONTEND_URL` | CORS origin(s), comma separated |
| `PUBLIC_URL` | Public **https** URL of this server (e.g. ngrok) so Twilio can hit `/webhooks/*`. Calls are disabled without it. |
| `CALL_CONCURRENCY` | Calls dialed in parallel (default 2) |
| `SARVAM_MODEL` | Default `sarvam-105b-conversations` |

Seed login: `kartik@brightdesk.in` / `VoiceFlow123!` (demo customers have fake numbers).

## How a call works

1. `POST /api/v1/workspaces/calls` creates `QUEUED` calls and a small in-process queue dials them via the Twilio REST API.
2. Twilio requests `/webhooks/twilio/voice/:callId` → the agent speaks the welcome message and listens (`<Gather input="speech">`).
3. Each customer utterance goes to `/webhooks/twilio/gather/:callId` → Sarvam AI replies → spoken back. The agent ends the call when done.
4. `/webhooks/twilio/status/:callId` updates status/duration; on completion Sarvam writes a summary and any payment commitment.

Webhooks verify the `X-Twilio-Signature` header.

## API

Auth (cookie session): `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`

Workspace (`/api/v1/workspaces`):
- `GET|PATCH /workspace`, `GET /stats`
- `GET|POST /customers`, `POST /customers/import`, `PATCH|DELETE /customers/:id`
- `GET|POST /agents`, `PATCH|DELETE /agents/:id`, `POST /agents/:id/test-chat`
- `GET /calls?status=`, `GET /calls/:id`, `POST /calls` `{ agentId, customerIds[] | allUnpaid }`

Integrations (`/api/v1/integrations`): `GET /`, `POST /sarvam/connect|test`, `POST /twilio/connect|test`
