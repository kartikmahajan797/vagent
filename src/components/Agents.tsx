'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Bot, ChevronRight, Pause, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { api, type Agent, type Language, type TranscriptTurn } from '@/lib/api';
import { Badge, EmptyState, LANGUAGES, Modal, VOICES, fmtDate } from './ui';

type Notify = (m: string, error?: boolean) => void;

export function Agents({ notify }: { notify: Notify }) {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Agent | null | 'new'>(null);

  const load = useCallback(() => api<{ items: Agent[] }>('/api/v1/workspaces/agents').then(r => setAgents(r.items)).catch(e => notify(e.message, true)), [notify]);
  useEffect(() => { load(); }, [load]);

  const selected = agents?.find(a => a.id === selectedId) ?? null;

  async function toggleStatus(a: Agent) {
    try {
      await api(`/api/v1/workspaces/agents/${a.id}`, { method: 'PATCH', json: { status: a.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' } });
      notify(a.status === 'ACTIVE' ? 'Agent paused' : 'Agent activated'); load();
    } catch (e) { notify((e as Error).message, true); }
  }
  async function remove(a: Agent) {
    if (!window.confirm(`Delete "${a.name}"? Call history will be kept.`)) return;
    try { await api(`/api/v1/workspaces/agents/${a.id}`, { method: 'DELETE' }); notify('Agent deleted'); setSelectedId(null); load(); }
    catch (e) { notify((e as Error).message, true); }
  }

  const modal = editing && <AgentModal agent={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={a => { setEditing(null); notify('Agent saved'); load(); setSelectedId(a.id); }} notify={notify} />;

  if (selected) return (
    <section className="page detail-page">
      <button className="back" onClick={() => setSelectedId(null)}>← All agents</button>
      <div className="detail-head">
        <div className="detail-title"><div className="large-agent-icon"><Bot size={23} /></div><div><h1>{selected.name}</h1><p>{selected.description}</p></div></div>
        <div className="actions">
          <button className="secondary" onClick={() => toggleStatus(selected)}>{selected.status === 'ACTIVE' ? <><Pause size={15} />Pause</> : <><Play size={15} />Activate</>}</button>
          <button className="secondary" onClick={() => setEditing(selected)}><Pencil size={15} />Edit</button>
          <button className="secondary danger" onClick={() => remove(selected)}><Trash2 size={15} />Delete</button>
        </div>
      </div>
      <div className="detail-grid">
        <section className="card info-panel">
          <h3>Agent information</h3>
          <div className="info-row"><span>Language</span><strong>{selected.language}</strong></div>
          <div className="info-row"><span>Voice</span><strong>{selected.voice}</strong></div>
          <div className="info-row"><span>Status</span><Badge tone={selected.status === 'ACTIVE' ? 'green' : 'amber'}>{selected.status === 'ACTIVE' ? 'Active' : 'Paused'}</Badge></div>
          <div className="info-row"><span>Calls made</span><strong>{selected._count?.calls ?? 0}</strong></div>
          <div className="info-row"><span>Created</span><strong>{fmtDate(selected.createdAt)}</strong></div>
          <div className="prompt-block"><span>Welcome message</span><p>{selected.welcomeMessage || '—'}</p></div>
          <div className="prompt-block"><span>System prompt</span><p>{selected.systemPrompt || '—'}</p></div>
        </section>
        <TestChat agent={selected} />
      </div>
      {modal}
    </section>
  );

  return (
    <div className="page">
      <div className="page-head"><div><p className="eyebrow">WORKSPACE</p><h1>Voice Agents</h1></div><button className="primary" onClick={() => setEditing('new')}><Plus size={17} />Create Agent</button></div>
      {agents && !agents.length && <section className="card"><EmptyState title="No voice agents yet" text="Create an agent that will talk to your customers on the phone." action={<button className="primary" onClick={() => setEditing('new')}><Plus size={16} />Create Agent</button>} /></section>}
      <div className="agent-grid">
        {agents?.map(a => (
          <article className="card agent-card" key={a.id}>
            <div className="agent-card-head"><div className="large-agent-icon"><Bot size={20} /></div><Badge tone={a.status === 'ACTIVE' ? 'green' : 'amber'}>{a.status === 'ACTIVE' ? 'Active' : 'Paused'}</Badge></div>
            <h3>{a.name}</h3><p>{a.description || 'No description'}</p>
            <div className="agent-meta"><div><span>Language</span><strong>{a.language}</strong></div><div><span>Voice</span><strong>{a.voice}</strong></div></div>
            <div className="agent-card-footer"><small>{a._count?.calls ?? 0} calls · Created {fmtDate(a.createdAt)}</small><div>
              <button className="icon-btn" onClick={() => setEditing(a)} aria-label="Edit agent"><Pencil size={15} /></button>
              <button className="icon-btn" onClick={() => setSelectedId(a.id)} aria-label="Open agent"><ChevronRight size={16} /></button>
            </div></div>
          </article>
        ))}
      </div>
      {modal}
    </div>
  );
}

function TestChat({ agent }: { agent: Agent }) {
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ended, setEnded] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const start = useCallback(async () => {
    let first: TranscriptTurn[] = [], err = '';
    try { const r = await api<{ reply: string }>(`/api/v1/workspaces/agents/${agent.id}/test-chat`, { method: 'POST', json: { messages: [] } }); first = [{ role: 'agent', text: r.reply }]; }
    catch (e) { err = (e as Error).message; }
    setTurns(first); setEnded(false); setError(err);
  }, [agent.id]);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) start(); });
    return () => { cancelled = true; };
  }, [start, agent.welcomeMessage, agent.systemPrompt]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }); }, [turns]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    const next: TranscriptTurn[] = [...turns, { role: 'customer', text }];
    setTurns(next); setInput(''); setBusy(true); setError('');
    try {
      const r = await api<{ reply: string; ended: boolean }>(`/api/v1/workspaces/agents/${agent.id}/test-chat`, { method: 'POST', json: { messages: next } });
      setTurns([...next, { role: 'agent', text: r.reply }]); setEnded(r.ended);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <section className="card conversation">
      <div className="card-head"><div><h3>Test this agent</h3><p>Chat as the customer — powered by Sarvam AI</p></div><button className="icon-btn" onClick={start} aria-label="Restart conversation"><RotateCcw size={15} /></button></div>
      <div className="messages">
        {turns.map((t, i) => <div key={i} className={`message ${t.role === 'agent' ? 'agent-msg' : 'customer-msg'}`}><small>{t.role === 'agent' ? 'Agent' : 'You (customer)'}</small><p>{t.text}</p></div>)}
        {busy && <div className="message agent-msg"><small>Agent</small><p>…</p></div>}
        {ended && <p className="chat-note">The agent ended the call.</p>}
        {error && <p className="form-error">{error}</p>}
        <div ref={endRef} />
      </div>
      <form className="composer" onSubmit={send}>
        <input aria-label="Message" value={input} onChange={e => setInput(e.target.value)} placeholder={ended ? 'Conversation ended — restart to test again' : 'Type what the customer would say…'} disabled={ended} />
        <button type="submit" disabled={busy || ended} aria-label="Send"><ArrowUpRight size={17} /></button>
      </form>
    </section>
  );
}

function AgentModal({ agent, onClose, onSaved, notify }: { agent: Agent | null; onClose: () => void; onSaved: (a: Agent) => void; notify: Notify }) {
  const [form, setForm] = useState({
    name: agent?.name ?? '', description: agent?.description ?? '', language: (agent?.language ?? 'Hinglish') as Language, voice: agent?.voice ?? VOICES[0],
    welcomeMessage: agent?.welcomeMessage ?? '', systemPrompt: agent?.systemPrompt ?? '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const saved = await api<Agent>(agent ? `/api/v1/workspaces/agents/${agent.id}` : '/api/v1/workspaces/agents', { method: agent ? 'PATCH' : 'POST', json: form });
      onSaved(saved);
    } catch (err) { notify((err as Error).message, true); }
    finally { setBusy(false); }
  }

  return (
    <Modal eyebrow={agent ? 'EDIT CONFIGURATION' : 'NEW AGENT'} title={agent ? 'Edit Voice Agent' : 'Create Voice Agent'} onClose={onClose}>
      <form className="agent-form" onSubmit={submit}>
        <label>Agent Name<input required value={form.name} onChange={set('name')} placeholder="e.g. Payment Reminder" /></label>
        <label>Description<textarea value={form.description} onChange={set('description')} placeholder="What does this agent do?" /></label>
        <div className="form-grid">
          <label>Language<select value={form.language} onChange={set('language')}>{LANGUAGES.map(l => <option key={l}>{l}</option>)}</select></label>
          <label>Voice<select value={form.voice} onChange={set('voice')}>{VOICES.map(v => <option key={v}>{v}</option>)}</select></label>
        </div>
        <label>Welcome Message<textarea value={form.welcomeMessage} onChange={set('welcomeMessage')} placeholder="First thing the agent says. Use {{customer}} for the customer's name." /></label>
        <label>System Prompt<textarea className="prompt-area" value={form.systemPrompt} onChange={set('systemPrompt')} placeholder="Describe the agent's role, tone, and call goal. Customer name, amount and due date are added automatically." /></label>
        <div className="modal-actions"><div><button type="button" className="secondary" onClick={onClose}>Cancel</button><button type="submit" className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save Agent'}</button></div></div>
      </form>
    </Modal>
  );
}
