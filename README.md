# VoiceFlow AI

AI voice agents that phone your customers (payment reminders, lead qualification, appointment reminders) in Hindi, Hinglish or English.

- **Frontend:** Next.js 16 + React 19 (`src/`), runs on http://localhost:3000
- **Backend:** Express + Prisma + PostgreSQL (`backend/`), runs on http://localhost:4000
- **Phone calls:** Twilio places the calls, Sarvam AI (`sarvam-105b-conversations`) decides what the agent says.

## 1. Run it locally

```bash
# Database (needs Docker Desktop running) — Postgres on port 5433
docker compose up -d

# Backend
cd backend
cp .env.example .env        # first time only, then edit secrets
npm install
npm run db:generate && npm run db:push && npm run db:seed
npm run dev

# Frontend (new terminal, project root)
npm install
npm run dev
```

Open http://localhost:3000 and sign up, or log in with the seed user `kartik@brightdesk.in` / `VoiceFlow123!`.

## 2. Make real phone calls

1. **Sarvam AI key** — create one at https://dashboard.sarvam.ai → in the app: *Settings → Sarvam AI → Connect*.
2. **Twilio** — create an account at https://www.twilio.com, get a phone number with voice capability, then in the app: *Settings → Telephony* → paste Account SID, Auth Token and the Twilio number.
   - Trial accounts can only call numbers you've verified in the Twilio console, and play a trial message first.
   - To call Indian numbers, enable India in Twilio *Voice → Settings → Geo permissions*.
3. **Public URL for webhooks** — Twilio must reach your backend during a call:
   ```bash
   ngrok http 4000
   ```
   Put the `https://….ngrok-free.app` URL in `backend/.env` as `PUBLIC_URL=...` and restart the backend.
4. **Test the agent without a phone** — *Voice Agents → open an agent* and chat in the "Test this agent" panel.
5. **Upload your list** — *Customers → Import CSV*. Columns: `name, phone, amount, due date` (10-digit numbers get +91 automatically; a sample CSV can be downloaded from the dialog).
6. **Call** — select customers and click *Call selected* (or the phone icon on a row, or *Call all unpaid*). Watch live status, transcript and AI summary in *Call History*.

## Checks

```bash
npm run lint && npm run typecheck && npm run build      # frontend
cd backend && npm run build                              # backend
```

## Frontend config

`NEXT_PUBLIC_API_URL` (default `http://localhost:4000`) — see `.env.example`.
