import { createHmac, timingSafeEqual } from 'node:crypto';
import type { TwilioConfig } from './providers.js';

const API = 'https://api.twilio.com/2010-04-01';

function authHeader(cfg: TwilioConfig) {
  return 'Basic ' + Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString('base64');
}

export async function twilioVerify(cfg: TwilioConfig) {
  const res = await fetch(`${API}/Accounts/${encodeURIComponent(cfg.accountSid)}.json`, { headers: { Authorization: authHeader(cfg) }, signal: AbortSignal.timeout(10000) });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `Twilio error ${res.status}`);
  return { friendlyName: data.friendly_name as string, status: data.status as string, type: data.type as string };
}

export async function twilioCreateCall(cfg: TwilioConfig, params: { to: string; url: string; statusCallback: string }) {
  // Twilio "Limited trial" accounts reject some optional parameters, so fall back to
  // simpler requests: full -> status callback only -> bare minimum (status is then polled).
  const levels: Array<{ body: URLSearchParams; statusCallback: boolean }> = [];
  const full = new URLSearchParams({ To: params.to, From: cfg.fromNumber, Url: params.url, StatusCallback: params.statusCallback, StatusCallbackMethod: 'POST', Timeout: '30' });
  for (const ev of ['initiated', 'ringing', 'answered', 'completed']) full.append('StatusCallbackEvent', ev);
  levels.push({ body: full, statusCallback: true });
  levels.push({ body: new URLSearchParams({ To: params.to, From: cfg.fromNumber, Url: params.url, StatusCallback: params.statusCallback }), statusCallback: true });
  levels.push({ body: new URLSearchParams({ To: params.to, From: cfg.fromNumber, Url: params.url }), statusCallback: false });

  let lastError = 'Could not start call';
  for (const level of levels) {
    const res = await fetch(`${API}/Accounts/${encodeURIComponent(cfg.accountSid)}/Calls.json`, {
      method: 'POST', headers: { Authorization: authHeader(cfg), 'Content-Type': 'application/x-www-form-urlencoded' }, body: level.body, signal: AbortSignal.timeout(15000),
    });
    const data: any = await res.json().catch(() => ({}));
    if (res.ok) return { sid: data.sid as string, status: data.status as string, statusCallback: level.statusCallback };
    lastError = data?.message || `Twilio error ${res.status}`;
    if (!/trial|disallowed|parameter/i.test(lastError)) break; // a real error (unverified number etc.) — don't retry
    console.warn(`Twilio rejected call parameters (${lastError}); retrying with fewer parameters`);
  }
  throw new Error(lastError);
}

export async function twilioFetchCall(cfg: TwilioConfig, sid: string) {
  const res = await fetch(`${API}/Accounts/${encodeURIComponent(cfg.accountSid)}/Calls/${encodeURIComponent(sid)}.json`, { headers: { Authorization: authHeader(cfg) }, signal: AbortSignal.timeout(10000) });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `Twilio error ${res.status}`);
  return { status: String(data.status || ''), duration: Number(data.duration || 0) };
}

// https://www.twilio.com/docs/usage/webhooks/webhooks-security
export function validTwilioSignature(authToken: string, url: string, params: Record<string, unknown>, signature: string | undefined) {
  if (!signature) return false;
  const payload = Object.keys(params).sort().reduce((acc, k) => acc + k + String(params[k] ?? ''), url);
  const expected = createHmac('sha1', authToken).update(payload).digest('base64');
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function xmlEscape(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export const twilioCallStatus: Record<string, 'QUEUED' | 'RINGING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'NO_ANSWER' | 'BUSY' | 'CANCELLED'> = {
  queued: 'QUEUED', initiated: 'QUEUED', ringing: 'RINGING', 'in-progress': 'IN_PROGRESS', answered: 'IN_PROGRESS',
  completed: 'COMPLETED', busy: 'BUSY', failed: 'FAILED', 'no-answer': 'NO_ANSWER', canceled: 'CANCELLED',
};
