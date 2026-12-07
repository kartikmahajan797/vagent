'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, KeyRound, Phone } from 'lucide-react';
import { api, type Integrations, type Workspace } from '@/lib/api';
import { Badge, fmtDateTime } from './ui';

type Notify = (m: string, error?: boolean) => void;
const TABS = [['Business', 'Business Information', Building2], ['Sarvam', 'Sarvam AI', KeyRound], ['Telephony', 'Telephony (Twilio)', Phone]] as const;

export function Settings({ notify, onWorkspaceRenamed }: { notify: Notify; onWorkspaceRenamed: (name: string) => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('Business');
  const [integrations, setIntegrations] = useState<Integrations | null>(null);
  const loadIntegrations = useCallback(() => api<Integrations>('/api/v1/integrations').then(setIntegrations).catch(e => notify(e.message, true)), [notify]);
  useEffect(() => { loadIntegrations(); }, [loadIntegrations]);

  return (
    <div className="page">
      <div className="page-head"><div><p className="eyebrow">CONFIGURATION</p><h1>Settings</h1></div></div>
      <div className="settings-layout">
        <aside className="settings-tabs">{TABS.map(([id, label, Icon]) => <button key={id} className={tab === id ? 'selected' : ''} onClick={() => setTab(id)}><Icon size={17} />{label}</button>)}</aside>
        <section className="card settings-content">
          {tab === 'Business' && <BusinessTab notify={notify} onRenamed={onWorkspaceRenamed} />}
          {tab === 'Sarvam' && <SarvamTab state={integrations?.sarvam} notify={notify} reload={loadIntegrations} />}
          {tab === 'Telephony' && <TwilioTab integrations={integrations} notify={notify} reload={loadIntegrations} />}
        </section>
      </div>
    </div>
  );
}

function BusinessTab({ notify, onRenamed }: { notify: Notify; onRenamed: (n: string) => void }) {
  const [form, setForm] = useState<{ name: string; supportEmail: string; supportPhone: string; timezone: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Workspace>('/api/v1/workspaces/workspace').then(w => setForm({ name: w.name, supportEmail: w.supportEmail ?? '', supportPhone: w.supportPhone ?? '', timezone: w.timezone })).catch(e => notify(e.message, true));
  }, [notify]);
  if (!form) return <p className="subtext">Loading…</p>;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => f && ({ ...f, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try { const w = await api<Workspace>('/api/v1/workspaces/workspace', { method: 'PATCH', json: form }); onRenamed(w.name); notify('Business settings saved'); }
    catch (err) { notify((err as Error).message, true); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={save}>
      <h2>Business Information</h2>
      <p className="subtext">The business name is used by your voice agents on calls.</p>
      <div className="form-grid">
        <label>Business name<input required minLength={2} value={form.name} onChange={set('name')} /></label>
        <label>Support email<input type="email" value={form.supportEmail} onChange={set('supportEmail')} /></label>
        <label>Phone number<input value={form.supportPhone} onChange={set('supportPhone')} /></label>
        <label>Time zone<select value={form.timezone} onChange={set('timezone')}><option>Asia/Kolkata</option><option>Asia/Dubai</option><option>Asia/Singapore</option><option>Europe/London</option><option>America/New_York</option></select></label>
      </div>
      <button className="primary save" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
    </form>
  );
}

function StatusLine({ name, sub, connected, configured, lastTestedAt }: { name: string; sub: string; connected?: boolean; configured?: boolean; lastTestedAt?: string | null }) {
  return (
    <div className="integration-status">
      <div className="provider-logo large">{name[0]}</div>
      <div><strong>{name}</strong><small>{sub}{lastTestedAt ? ` · last checked ${fmtDateTime(lastTestedAt)}` : ''}</small></div>
      <Badge tone={connected ? 'green' : configured ? 'red' : 'amber'}>{connected ? 'Connected' : configured ? 'Check failed' : 'Not Connected'}</Badge>
    </div>
  );
}

function SarvamTab({ state, notify, reload }: { state?: Integrations['sarvam']; notify: Notify; reload: () => void }) {
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(path: string, json?: unknown) {
    setBusy(true);
    try { const r = await api<{ message: string }>(`/api/v1/integrations/sarvam/${path}`, { method: 'POST', json: json ?? {} }); notify(r.message); setApiKey(''); }
    catch (e) { notify((e as Error).message, true); }
    finally { setBusy(false); reload(); }
  }
  return (
    <>
      <h2>Sarvam AI</h2>
      <p className="subtext">Sarvam AI is the agent&apos;s brain — it decides what to say during calls. Get a key at dashboard.sarvam.ai. The key is encrypted on the server.</p>
      <StatusLine name="Sarvam AI" sub="Conversation AI" {...state} />
      <form onSubmit={e => { e.preventDefault(); run('connect', { apiKey }); }}>
        <label className="api-label">API Key<div className="key-input"><KeyRound size={16} /><input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder={state?.configured ? '•••••••• (saved — enter a new key to replace)' : 'Enter your Sarvam AI API key'} autoComplete="off" /></div></label>
        <div className="integration-actions">
          <button className="primary" type="submit" disabled={busy || apiKey.trim().length < 10}>{busy ? 'Checking…' : state?.configured ? 'Replace key' : 'Connect'}</button>
          <button className="secondary" type="button" disabled={busy || !state?.configured} onClick={() => run('test')}>Test Connection</button>
        </div>
      </form>
    </>
  );
}

function TwilioTab({ integrations, notify, reload }: { integrations: Integrations | null; notify: Notify; reload: () => void }) {
  const t = integrations?.twilio;
  const [form, setForm] = useState({ accountSid: '', authToken: '', fromNumber: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));
  async function run(path: string, json?: unknown) {
    setBusy(true);
    try { const r = await api<{ message: string }>(`/api/v1/integrations/twilio/${path}`, { method: 'POST', json: json ?? {} }); notify(r.message); setForm({ accountSid: '', authToken: '', fromNumber: '' }); }
    catch (e) { notify((e as Error).message, true); }
    finally { setBusy(false); reload(); }
  }
  return (
    <>
      <h2>Telephony (Twilio)</h2>
      <p className="subtext">Twilio places the actual phone calls. Find the Account SID and Auth Token on the Twilio Console home page, and buy or use a Twilio phone number. Trial accounts can only call numbers you have verified in Twilio.</p>
      <StatusLine name="Twilio" sub={t?.fromNumber ? `Calling from ${t.fromNumber}` : 'Phone calls'} {...t} />
      {integrations && !integrations.publicUrl && (
        <p className="form-error">Backend PUBLIC_URL is not set, so Twilio cannot reach the call webhooks. Run <code>ngrok http 4000</code> and put the https URL in <code>backend/.env</code> as PUBLIC_URL, then restart the backend.</p>
      )}
      {integrations?.publicUrl && <p className="subtext">Webhook base: <code>{integrations.publicUrl}</code></p>}
      <form onSubmit={e => { e.preventDefault(); run('connect', form); }}>
        <div className="form-grid">
          <label>Account SID<input value={form.accountSid} onChange={set('accountSid')} placeholder={t?.accountSid ?? 'ACxxxxxxxxxxxxxxxx'} autoComplete="off" /></label>
          <label>Auth Token<input type="password" value={form.authToken} onChange={set('authToken')} placeholder={t?.configured ? '•••••••• (saved)' : 'Auth token'} autoComplete="off" /></label>
          <label>Twilio phone number<input value={form.fromNumber} onChange={set('fromNumber')} placeholder={t?.fromNumber ?? '+1 415 555 0100'} /></label>
        </div>
        <div className="integration-actions">
          <button className="primary" type="submit" disabled={busy || !form.accountSid || !form.authToken || !form.fromNumber}>{busy ? 'Checking…' : t?.configured ? 'Update' : 'Connect'}</button>
          <button className="secondary" type="button" disabled={busy || !t?.configured} onClick={() => run('test')}>Test Connection</button>
        </div>
      </form>
    </>
  );
}
