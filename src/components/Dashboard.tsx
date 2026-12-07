'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Bot, CheckCircle2, ChevronRight, Clock3, PhoneCall, Plus, Users, XCircle } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, type Agent, type Call, type Integrations, type Stats } from '@/lib/api';
import { Badge, EmptyState, callStatusLabel, callStatusTone, cx, fmtDateTime, fmtDuration } from './ui';
import type { Page } from './nav';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function Dashboard({ userName, go, onError }: { userName: string; go: (p: Page) => void; onError: (m: string) => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [integrations, setIntegrations] = useState<Integrations | null>(null);

  useEffect(() => {
    Promise.all([
      api<Stats>('/api/v1/workspaces/stats'),
      api<{ items: Agent[] }>('/api/v1/workspaces/agents'),
      api<{ items: Call[] }>('/api/v1/workspaces/calls'),
      api<Integrations>('/api/v1/integrations'),
    ]).then(([s, a, c, i]) => { setStats(s); setAgents(a.items); setCalls(c.items.slice(0, 5)); setIntegrations(i); })
      .catch(e => onError(e.message));
  }, [onError]);

  const setupSteps = integrations ? [
    { done: integrations.sarvam.connected, label: 'Connect Sarvam AI (agent brain)' },
    { done: integrations.twilio.connected, label: 'Connect Twilio (phone calls)' },
    { done: !!integrations.publicUrl, label: 'Set PUBLIC_URL on the backend (ngrok)' },
    { done: (stats?.customers ?? 0) > 0, label: 'Import your customer list' },
  ] : [];
  const setupDone = setupSteps.every(s => s.done);

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">OVERVIEW</p><h1>{greeting()}, {userName.split(' ')[0]}</h1></div>
        <button className="primary" onClick={() => go('Customers')}><PhoneCall size={17} />Start Calling</button>
      </div>

      {integrations && !setupDone && (
        <section className="card setup-card">
          <div><h3>Finish setup to make real calls</h3><p className="subtext">Complete these steps once.</p></div>
          <ul>{setupSteps.map(s => <li key={s.label} className={cx(s.done && 'done')}><CheckCircle2 size={16} />{s.label}</li>)}</ul>
          <div className="actions"><button className="secondary" onClick={() => go('Settings')}>Open Settings</button><button className="secondary" onClick={() => go('Customers')}><Users size={15} />Customers</button></div>
        </section>
      )}

      <div className="metrics">
        <Metric label="Total Calls" value={stats?.totalCalls} icon={PhoneCall} />
        <Metric label="Completed Calls" value={stats?.completed} icon={CheckCircle2} />
        <Metric label="Failed / Missed" value={stats?.failed} icon={XCircle} red />
        <Metric label="Total Call Minutes" value={stats?.minutes} icon={Clock3} />
      </div>

      <div className="dash-grid">
        <section className="card activity">
          <div className="card-head"><div><h3>Call activity</h3><p>Calls over the last 7 days</p></div></div>
          <div className="chart real-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.activity ?? []} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
                <defs><linearGradient id="voiceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6767df" stopOpacity={0.22} /><stop offset="100%" stopColor="#6767df" stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid stroke="#eef0f5" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#9a9fab', fontSize: 10 }} dy={8} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#a4a7b3', fontSize: 10 }} />
                <Tooltip cursor={{ stroke: '#d9daf6', strokeWidth: 1 }} contentStyle={{ border: '1px solid #e8e9f1', borderRadius: '8px', boxShadow: '0 10px 24px rgba(30,34,58,.10)', fontSize: '12px' }} />
                <Area type="monotone" dataKey="calls" stroke="#6262d6" strokeWidth={2.5} fill="url(#voiceFill)" activeDot={{ r: 5, fill: '#6262d6', stroke: '#fff', strokeWidth: 3 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card agent-status">
          <div className="card-head"><div><h3>Voice agents</h3><p>{agents.filter(a => a.status === 'ACTIVE').length} active</p></div><button className="icon-btn" onClick={() => go('Voice Agents')} aria-label="Open voice agents"><ArrowUpRight size={16} /></button></div>
          <div className="status-list">
            {agents.length ? agents.slice(0, 5).map(a => (
              <button key={a.id} onClick={() => go('Voice Agents')}>
                <div className="agent-icon"><Bot size={16} /></div>
                <div><strong>{a.name}</strong><small>{a.language} · {a.voice.split(' · ')[0]}</small></div>
                <Badge tone={a.status === 'ACTIVE' ? 'green' : 'amber'}>{a.status === 'ACTIVE' ? 'Active' : 'Paused'}</Badge>
              </button>
            )) : <EmptyState title="No agents yet" text="Create your first voice agent." action={<button className="secondary" onClick={() => go('Voice Agents')}><Plus size={15} />Create agent</button>} />}
          </div>
        </section>
      </div>

      <section className="card recent">
        <div className="card-head"><div><h3>Recent calls</h3><p>Latest customer conversations</p></div><button className="text-btn" onClick={() => go('Call History')}>View all <ChevronRight size={14} /></button></div>
        {calls.length ? (
          <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Voice Agent</th><th>Duration</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>{calls.map(c => <tr key={c.id}><td><strong>{c.customer?.name ?? 'Unknown'}</strong><small>{c.phone}</small></td><td>{c.agent?.name ?? '—'}</td><td>{fmtDuration(c.durationSeconds)}</td><td><Badge tone={callStatusTone[c.status]}>{callStatusLabel[c.status]}</Badge></td><td>{fmtDateTime(c.createdAt)}</td></tr>)}</tbody>
          </table></div>
        ) : <EmptyState title="No calls yet" text="Import customers and start a call to see activity here." />}
      </section>
    </div>
  );
}

function Metric({ label, value, icon: Icon, red = false }: { label: string; value: number | undefined; icon: typeof PhoneCall; red?: boolean }) {
  return (
    <section className="metric-card card">
      <div className="metric-top"><span>{label}</span><div className={cx('metric-icon', red && 'red')}><Icon size={17} /></div></div>
      <strong>{value === undefined ? '—' : value.toLocaleString('en-IN')}</strong>
    </section>
  );
}
