import { Router } from 'express';
import { z } from 'zod';
import { getProviderConfig, providerStatus, saveProviderConfig } from '../lib/providers.js';
import { sarvamChat } from '../lib/sarvam.js';
import { twilioVerify } from '../lib/twilio.js';
import { normalizePhone } from '../lib/phone.js';
import { publicUrl } from '../lib/dialer.js';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.js';

export const integrationRouter = Router();
integrationRouter.use(requireAuth);
const ADMIN = requireRole('OWNER', 'ADMIN');
const ws = (req: AuthRequest) => req.auth!.workspaceId;

integrationRouter.get('/', async (req: AuthRequest, res) => {
  const [sarvam, twilio, twilioCfg] = await Promise.all([providerStatus(ws(req), 'sarvam'), providerStatus(ws(req), 'twilio'), getProviderConfig(ws(req), 'twilio')]);
  res.json({
    sarvam,
    twilio: { ...twilio, fromNumber: twilioCfg?.fromNumber ?? null, accountSid: twilioCfg ? twilioCfg.accountSid.slice(0, 6) + '…' : null },
    publicUrl: publicUrl(),
  });
});

/* ---------- Sarvam AI (LLM) ---------- */
async function testSarvam(apiKey: string) {
  await sarvamChat(apiKey, [{ role: 'user', content: 'Reply with the single word OK.' }], { maxTokens: 20, timeoutMs: 20000 });
}

integrationRouter.post('/sarvam/connect', ADMIN, async (req: AuthRequest, res) => {
  const p = z.object({ apiKey: z.string().trim().min(10) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'A valid Sarvam API key is required' });
  try {
    await testSarvam(p.data.apiKey);
  } catch (e: any) {
    return res.status(400).json({ error: `Sarvam rejected the key: ${e?.message ?? 'unknown error'}` });
  }
  await saveProviderConfig(ws(req), 'sarvam', { apiKey: p.data.apiKey }, true);
  res.json({ connected: true, message: 'Sarvam AI connected' });
});

integrationRouter.post('/sarvam/test', ADMIN, async (req: AuthRequest, res) => {
  const cfg = await getProviderConfig(ws(req), 'sarvam');
  if (!cfg) return res.status(400).json({ error: 'Sarvam is not configured' });
  try { await testSarvam(cfg.apiKey); await saveProviderConfig(ws(req), 'sarvam', cfg, true); res.json({ connected: true, message: 'Sarvam AI is working' }); }
  catch (e: any) { await saveProviderConfig(ws(req), 'sarvam', cfg, false); res.status(400).json({ error: `Sarvam test failed: ${e?.message}` }); }
});

/* ---------- Twilio (telephony) ---------- */
integrationRouter.post('/twilio/connect', ADMIN, async (req: AuthRequest, res) => {
  const p = z.object({ accountSid: z.string().trim().regex(/^AC[a-f0-9]{32}$/i, 'Account SID starts with AC and has 34 characters'), authToken: z.string().trim().min(16), fromNumber: z.string().trim() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message ?? 'Invalid Twilio details' });
  const fromNumber = normalizePhone(p.data.fromNumber);
  if (!fromNumber) return res.status(400).json({ error: 'Invalid Twilio phone number' });
  const cfg = { accountSid: p.data.accountSid, authToken: p.data.authToken, fromNumber };
  try {
    const acct = await twilioVerify(cfg);
    await saveProviderConfig(ws(req), 'twilio', cfg, true);
    res.json({ connected: true, message: `Twilio connected (${acct.friendlyName}, ${acct.type})` });
  } catch (e: any) {
    res.status(400).json({ error: `Twilio rejected the credentials: ${e?.message ?? 'unknown error'}` });
  }
});

integrationRouter.post('/twilio/test', ADMIN, async (req: AuthRequest, res) => {
  const cfg = await getProviderConfig(ws(req), 'twilio');
  if (!cfg) return res.status(400).json({ error: 'Twilio is not configured' });
  try { const a = await twilioVerify(cfg); await saveProviderConfig(ws(req), 'twilio', cfg, true); res.json({ connected: true, message: `Twilio OK (${a.type} account)` }); }
  catch (e: any) { await saveProviderConfig(ws(req), 'twilio', cfg, false); res.status(400).json({ error: `Twilio test failed: ${e?.message}` }); }
});
