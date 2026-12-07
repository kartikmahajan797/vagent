import { Router, type Request, type Response, type NextFunction } from 'express';
import { prisma } from '../lib/prisma.js';
import { getProviderConfig } from '../lib/providers.js';
import { validTwilioSignature, xmlEscape, twilioCallStatus } from '../lib/twilio.js';
import { timingSafeEqual } from 'node:crypto';
import { callToken, publicUrl, summarizeCall } from '../lib/dialer.js';
import { sarvamChat } from '../lib/sarvam.js';
import { buildSystemPrompt, fillTemplate, speechLocale, splitEnd, toChatMessages, twilioVoice, type TranscriptTurn } from '../lib/agentPrompt.js';

// Twilio calls these endpoints during a live phone call.
export const webhookRouter = Router();
const MAX_TURNS = 16;
const MAX_SILENCE = 2;

async function loadCall(callId: string) {
  return prisma.call.findUnique({ where: { id: callId }, include: { agent: true, customer: true, workspace: true } });
}
type LoadedCall = NonNullable<Awaited<ReturnType<typeof loadCall>>>;

// Verify the request really came from Twilio for this workspace.
async function verifyTwilio(req: Request, res: Response, next: NextFunction) {
  const call = await loadCall(String(req.params.callId));
  if (!call) return res.status(404).type('text/xml').send('<Response><Hangup/></Response>');
  const cfg = await getProviderConfig(call.workspaceId, 'twilio');
  const base = publicUrl();
  if (!cfg || !base) return res.status(403).send('Not configured');
  const url = base + req.originalUrl;
  const given = Buffer.from(String(req.query.t || ''));
  const expected = Buffer.from(callToken(call.id));
  const tokenOk = given.length === expected.length && timingSafeEqual(given, expected);
  const signatureOk = validTwilioSignature(cfg.authToken, url, req.body || {}, req.header('X-Twilio-Signature'));
  if (!tokenOk && !signatureOk) {
    console.warn('Rejected webhook without valid signature/token', req.originalUrl.replace(/t=[^&]+/, 't=***'));
    return res.status(403).send('Invalid signature');
  }
  res.locals.call = call;
  next();
}

function say(call: LoadedCall, text: string) {
  const language = call.agent?.language ?? 'English';
  return `<Say voice="${twilioVoice(call.agent?.voice ?? '', language)}" language="${speechLocale(language)}">${xmlEscape(text)}</Say>`;
}

function listen(call: LoadedCall, text: string, silence = 0) {
  const language = call.agent?.language ?? 'English';
  const action = `${publicUrl()}/webhooks/twilio/gather/${call.id}`;
  return `<?xml version="1.0" encoding="UTF-8"?><Response>`
    + `<Gather input="speech" language="${speechLocale(language)}" speechTimeout="auto" actionOnEmptyResult="true" action="${xmlEscape(action + `?t=${callToken(call.id)}&silence=${silence}`)}" method="POST">${say(call, text)}</Gather>`
    + `</Response>`;
}

function hangup(call: LoadedCall, text: string) {
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${text ? say(call, text) : ''}<Hangup/></Response>`;
}

async function appendTurns(callId: string, existing: TranscriptTurn[], ...turns: TranscriptTurn[]) {
  const transcript = [...existing, ...turns.map(t => ({ ...t, at: new Date().toISOString() }))];
  await prisma.call.update({ where: { id: callId }, data: { transcript } });
  return transcript;
}

webhookRouter.post('/twilio/voice/:callId', verifyTwilio, async (_req, res) => {
  const call = res.locals.call as LoadedCall;
  const welcome = fillTemplate(call.agent?.welcomeMessage || `Hello, this is a call from ${call.workspace.name}.`, { customer: call.customer, business: call.workspace.name });
  await prisma.call.update({ where: { id: call.id }, data: { status: 'IN_PROGRESS', startedAt: call.startedAt ?? new Date() } });
  await appendTurns(call.id, [], { role: 'agent', text: welcome });
  res.type('text/xml').send(listen(call, welcome));
});

webhookRouter.post('/twilio/gather/:callId', verifyTwilio, async (req, res) => {
  const call = res.locals.call as LoadedCall;
  const turns = (call.transcript as TranscriptTurn[] | null) ?? [];
  const speech = String(req.body?.SpeechResult || '').trim();
  const silence = Number(req.query.silence || 0);
  const english = call.agent?.language === 'English';

  if (!speech) {
    if (silence + 1 >= MAX_SILENCE) return res.type('text/xml').send(hangup(call, english ? 'I could not hear you. We will call back later. Goodbye.' : 'Aawaz nahi aa rahi. Hum baad mein call karenge. Dhanyavaad.'));
    return res.type('text/xml').send(listen(call, english ? 'Sorry, are you there?' : 'Hello, kya aap sun pa rahe hain?', silence + 1));
  }

  let transcript = await appendTurns(call.id, turns, { role: 'customer', text: speech });
  const sarvam = await getProviderConfig(call.workspaceId, 'sarvam');
  if (!sarvam || !call.agent) {
    return res.type('text/xml').send(hangup(call, english ? 'Thank you. Our team will contact you soon. Goodbye.' : 'Dhanyavaad. Hamari team aapse jaldi sampark karegi.'));
  }
  try {
    const system = buildSystemPrompt(call.agent, call.workspace, call.customer);
    const reply = await sarvamChat(sarvam.apiKey, toChatMessages(system, '', transcript), { maxTokens: 250, timeoutMs: 10000 });
    const { text, ended } = splitEnd(reply);
    transcript = await appendTurns(call.id, transcript, { role: 'agent', text });
    const tooLong = transcript.filter(t => t.role === 'customer').length >= MAX_TURNS;
    res.type('text/xml').send(ended || tooLong ? hangup(call, text) : listen(call, text));
  } catch (e: any) {
    console.error('Sarvam reply failed', call.id, e?.message);
    await prisma.call.update({ where: { id: call.id }, data: { error: `AI reply failed: ${e?.message ?? 'unknown'}` } });
    res.type('text/xml').send(hangup(call, english ? 'Sorry, we are facing a technical issue. We will call you back. Goodbye.' : 'Maaf kijiye, technical problem hai. Hum aapko dobara call karenge.'));
  }
});

webhookRouter.post('/twilio/status/:callId', verifyTwilio, async (req, res) => {
  const call = res.locals.call as LoadedCall;
  const twStatus = String(req.body?.CallStatus || '');
  const status = twilioCallStatus[twStatus];
  const finals = ['COMPLETED', 'FAILED', 'NO_ANSWER', 'BUSY', 'CANCELLED'];
  const final = finals.includes(status ?? '');
  const alreadyFinal = finals.includes(call.status);
  if (status && !(alreadyFinal && !final)) {
    await prisma.call.update({ where: { id: call.id }, data: {
      status,
      providerCallId: call.providerCallId ?? (req.body?.CallSid || null),
      ...(req.body?.CallDuration ? { durationSeconds: Number(req.body.CallDuration) || 0 } : {}),
      ...(final ? { endedAt: new Date() } : {}),
      ...(twStatus === 'failed' && req.body?.ErrorMessage ? { error: String(req.body.ErrorMessage) } : {}),
    } });
  }
  res.status(204).end();
  if (status === 'COMPLETED') summarizeCall(call.id).catch(() => {});
});
