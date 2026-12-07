# VoiceFlow AI

- Frontend: Next.js 16 App Router + React 19 + TypeScript in `src/` (components in `src/components`, API client in `src/lib/api.ts`)
- Backend: Express 5 + Prisma + PostgreSQL in `backend/`
- Calls: Twilio (telephony) + Sarvam AI (LLM) behind `backend/src/lib/*`
- Provider credentials are stored encrypted (AES-256-GCM); never return them to the client
- Validate every request body with zod and always scope queries by `workspaceId`
