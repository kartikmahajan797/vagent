import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.js';
import { resourceRouter } from './routes/resources.js';
import { integrationRouter } from './routes/integrations.js';
import { webhookRouter } from './routes/webhooks.js';
import { publicUrl, resumeQueuedCalls } from './lib/dialer.js';

if (!process.env.JWT_SECRET && !process.env.ENCRYPTION_KEY) {
  console.error('Set ENCRYPTION_KEY (or JWT_SECRET) in backend/.env');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1); // behind ngrok / a load balancer
app.use(helmet());
app.use(cors({ origin: (process.env.FRONTEND_URL || 'http://localhost:3000').split(',').map(s => s.trim()), credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: false })); // Twilio webhooks
app.use(cookieParser());

app.get('/health', (_req, res) => res.json({ ok: true, service: 'VoiceFlow API', publicUrl: publicUrl() }));
app.use('/api/auth', authRouter);
app.use('/api/v1/workspaces', resourceRouter);
app.use('/api/v1/integrations', integrationRouter);
app.use('/webhooks', webhookRouter);

app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  const dbDown = err?.name === 'PrismaClientInitializationError';
  res.status(dbDown ? 503 : 500).json({ error: dbDown ? 'Database is not reachable. Is PostgreSQL running?' : 'Internal server error' });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => {
  console.log(`VoiceFlow backend listening on http://localhost:${port}`);
  if (!publicUrl()) console.warn('PUBLIC_URL is not set — phone calls are disabled until you set it (e.g. an ngrok https URL).');
  resumeQueuedCalls();
});
