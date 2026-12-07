import { createHmac } from 'node:crypto';
import { prisma } from './prisma.js';
import { getProviderConfig } from './providers.js';
import { twilioCreateCall, twilioFetchCall, twilioCallStatus } from './twilio.js';
import { sarvamChat } from './sarvam.js';
import type { TranscriptTurn } from './agentPrompt.js';

// Per-call secret token added to webhook URLs. Some Twilio trial requests arrive without
// an X-Twilio-Signature header, so a request is accepted with either a valid signature
// or this token (which only the server can compute).
export function callToken(callId: string) {
  const secret = process.env.ENCRYPTION_KEY || process.env.JWT_SECRET || '';
  return createHmac('sha256', secret).update(`call:${callId}`).digest('hex').slice(0, 32);
}

export function publicUrl() {
  const url = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
  return /^https:\/\//.test(url) ? url : null;
}

// In-memory outbound queue. Calls are dialed with limited concurrency so a big list
// doesn't fire hundreds of calls at once. Queued calls survive restarts (status QUEUED,
// no providerCallId) and are picked up again by resumeQueuedCalls().
const CONCURRENCY = Math.max(1, Number(process.env.CALL_CONCURRENCY || 2));
const queue: string[] = [];
let active = 0;

export function enqueueCalls(ids: string[]) {
  for (const id of ids) if (!queue.includes(id)) queue.push(id);
  pump();
}

function pump() {
  while (active < CONCURRENCY && queue.length) {
    const id = queue.shift()!;
    active++;
    dial(id).catch(err => console.error('Dial error', id, err)).finally(() => { active--; setTimeout(pump, 1500); });
  }
}

async function dial(callId: string) {
  const call = await prisma.call.findUnique({ where: { id: callId } });
  if (!call || call.status !== 'QUEUED' || call.providerCallId) return;
  const base = publicUrl();
  const twilio = await getProviderConfig(call.workspaceId, 'twilio');
  const fail = (error: string) => prisma.call.update({ where: { id: callId }, data: { status: 'FAILED', error, endedAt: new Date() } });
  if (!base) return fail('PUBLIC_URL is not set to an https URL on the backend');
  if (!twilio) return fail('Twilio is not configured in Settings');
  try {
    const created = await twilioCreateCall(twilio, {
      to: call.phone,
      url: `${base}/webhooks/twilio/voice/${call.id}?t=${callToken(call.id)}`,
      statusCallback: `${base}/webhooks/twilio/status/${call.id}?t=${callToken(call.id)}`,
    });
    await prisma.call.update({ where: { id: callId }, data: { providerCallId: created.sid, startedAt: new Date() } });
    pollCall(callId, created.sid);
  } catch (e: any) {
    await fail(e?.message || 'Could not start call');
  }
}

const FINAL = ['COMPLETED', 'FAILED', 'NO_ANSWER', 'BUSY', 'CANCELLED'];

// Poll Twilio for the call's status. Needed on trial accounts where status callbacks
// are not allowed, and a safety net if a callback is ever missed.
function pollCall(callId: string, sid: string, startedAt = Date.now()) {
  setTimeout(async () => {
    try {
      const call = await prisma.call.findUnique({ where: { id: callId } });
      if (!call || FINAL.includes(call.status)) return;
      const twilio = await getProviderConfig(call.workspaceId, 'twilio');
      if (!twilio) return;
      const remote = await twilioFetchCall(twilio, sid);
      const status = twilioCallStatus[remote.status];
      if (status && status !== call.status) {
        const final = FINAL.includes(status);
        await prisma.call.update({ where: { id: callId }, data: { status, ...(final ? { endedAt: new Date(), durationSeconds: remote.duration } : {}) } });
        if (status === 'COMPLETED') summarizeCall(callId).catch(() => {});
        if (final) return;
      }
    } catch (e: any) {
      console.warn('Status poll failed for call', callId, e?.message);
    }
    if (Date.now() - startedAt < 30 * 60 * 1000) pollCall(callId, sid, startedAt);
  }, 5000);
}

export async function resumeQueuedCalls() {
  try {
    const pending = await prisma.call.findMany({ where: { status: 'QUEUED', providerCallId: null }, select: { id: true }, orderBy: { createdAt: 'asc' }, take: 500 });
    if (pending.length) { console.log(`Resuming ${pending.length} queued call(s)`); enqueueCalls(pending.map(p => p.id)); }
  } catch (e: any) {
    console.warn('Could not resume queued calls:', e?.message);
  }
}

// After a call ends, ask Sarvam for a short summary + any payment commitment.
const summarizing = new Set<string>();
export async function summarizeCall(callId: string) {
  if (summarizing.has(callId)) return;
  summarizing.add(callId);
  try { await doSummarize(callId); } finally { summarizing.delete(callId); }
}

async function doSummarize(callId: string) {
  const call = await prisma.call.findUnique({ where: { id: callId } });
  const turns = (call?.transcript as TranscriptTurn[] | null) ?? [];
  if (!call || call.summary || !turns.some(t => t.role === 'customer')) return;
  const sarvam = await getProviderConfig(call.workspaceId, 'sarvam');
  if (!sarvam) return;
  const transcript = turns.map(t => `${t.role === 'agent' ? 'Agent' : 'Customer'}: ${t.text}`).join('\n');
  try {
    const reply = await sarvamChat(sarvam.apiKey, [
      { role: 'system', content: 'You analyse phone call transcripts. Reply with ONLY a JSON object, no other text: {"summary": string (2 sentences, English), "commitment": null | {"amount": number|null, "date": "YYYY-MM-DD"|null, "note": string}}. "commitment" is a promise by the customer to pay or take an action.' },
      { role: 'user', content: transcript },
    ], { maxTokens: 400, temperature: 0.2, timeoutMs: 30000 });
    const json = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1));
    await prisma.call.update({ where: { id: callId }, data: { summary: String(json.summary || '').slice(0, 2000) || null } });
    if (json.commitment && call.customerId) {
      const date = json.commitment.date ? new Date(json.commitment.date) : null;
      await prisma.commitment.create({ data: {
        customerId: call.customerId, callId,
        amount: Number.isFinite(json.commitment.amount) ? Math.round(json.commitment.amount) : null,
        promiseDate: date && !isNaN(date.getTime()) ? date : null,
        note: String(json.commitment.note || 'Commitment captured on call').slice(0, 500),
      } });
    }
  } catch (e: any) {
    console.warn('Summary failed for call', callId, e?.message);
  }
}
