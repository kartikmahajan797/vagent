'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Download, RefreshCw, X } from 'lucide-react';
import { api, type Call } from '@/lib/api';
import { Badge, EmptyState, callStatusLabel, callStatusTone, fmtDate, fmtDateTime, fmtDuration, inr, isActiveCall } from './ui';

const FILTERS = ['All', 'Active', 'Completed', 'Failed', 'No Answer', 'Busy'];

export function CallHistory({ notify }: { notify: (m: string, error?: boolean) => void }) {
  const [filter, setFilter] = useState('All');
  const [calls, setCalls] = useState<Call[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(() => api<{ items: Call[] }>(`/api/v1/workspaces/calls${filter === 'All' ? '' : `?status=${encodeURIComponent(filter)}`}`).then(r => setCalls(r.items)).catch(e => notify(e.message, true)), [filter, notify]);
  useEffect(() => { load(); }, [load]);

  // Auto-refresh while any call is still running.
  const anyActive = calls?.some(c => isActiveCall(c.status));
  useEffect(() => {
    if (!anyActive) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [anyActive, load]);

  function exportCsv() {
    if (!calls?.length) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Customer', 'Phone', 'Agent', 'Status', 'Duration (s)', 'Date', 'Summary', 'Error'].join(',')]
      .concat(calls.map(c => [c.customer?.name, c.phone, c.agent?.name, callStatusLabel[c.status], c.durationSeconds, c.createdAt, c.summary, c.error].map(esc).join(',')));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `calls-${new Date().toISOString().slice(0, 10)}.csv` }).click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">ACTIVITY</p><h1>Call History</h1></div>
        <div className="actions"><button className="secondary" onClick={load}><RefreshCw size={15} />Refresh</button><button className="secondary" onClick={exportCsv} disabled={!calls?.length}><Download size={16} />Export</button></div>
      </div>
      <section className="card">
        <div className="card-head table-toolbar">
          <div className="filter-tabs">{FILTERS.map(f => <button key={f} className={filter === f ? 'selected' : ''} onClick={() => setFilter(f)}>{f}</button>)}</div>
          <span className="result-count">{anyActive && <span className="live-dot">Live · </span>}{calls?.length ?? 0} calls</span>
        </div>
        {calls && !calls.length ? <EmptyState title="No calls" text="Go to Customers and start a call." /> : (
          <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Phone Number</th><th>Voice Agent</th><th>Duration</th><th>Call Status</th><th>Date</th><th></th></tr></thead>
            <tbody>{calls?.map(c => (
              <tr key={c.id} className="click-row" onClick={() => setSelectedId(c.id)}>
                <td><strong>{c.customer?.name ?? 'Unknown'}</strong>{c.error && <small className="error-text" title={c.error}>{c.error}</small>}</td>
                <td>{c.phone}</td><td>{c.agent?.name ?? '—'}</td><td>{fmtDuration(c.durationSeconds)}</td>
                <td><Badge tone={callStatusTone[c.status]}>{callStatusLabel[c.status]}</Badge></td>
                <td>{fmtDateTime(c.createdAt)}</td><td><ChevronRight size={15} /></td>
              </tr>
            ))}</tbody></table></div>
        )}
      </section>
      {selectedId && <CallDrawer id={selectedId} onClose={() => setSelectedId(null)} notify={notify} />}
    </div>
  );
}

function CallDrawer({ id, onClose, notify }: { id: string; onClose: () => void; notify: (m: string, error?: boolean) => void }) {
  const [call, setCall] = useState<Call | null>(null);
  const load = useCallback(() => api<Call>(`/api/v1/workspaces/calls/${id}`).then(setCall).catch(e => notify(e.message, true)), [id, notify]);
  useEffect(() => { load(); }, [load]);
  const active = call && isActiveCall(call.status);
  useEffect(() => { if (!active) return; const t = setInterval(load, 3000); return () => clearInterval(t); }, [active, load]);

  return (
    <div className="drawer-backdrop" onMouseDown={onClose}>
      <aside className="call-drawer" onMouseDown={e => e.stopPropagation()}>
        <div className="drawer-head"><div><p className="eyebrow">CALL DETAILS</p><h2>{call?.customer?.name ?? call?.phone ?? 'Loading…'}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={17} /></button></div>
        {call && <>
          <div className="call-summary">
            <div><small>Voice Agent</small><strong>{call.agent?.name ?? '—'}</strong></div>
            <div><small>Duration</small><strong>{fmtDuration(call.durationSeconds)}</strong></div>
            <div><small>Status</small><Badge tone={callStatusTone[call.status]}>{callStatusLabel[call.status]}</Badge></div>
            <div><small>Date</small><strong>{fmtDateTime(call.createdAt)}</strong></div>
          </div>
          {call.error && <p className="form-error">{call.error}</p>}
          <h3>Call summary</h3>
          <p className="summary-text">{call.summary ?? (active ? 'Call in progress…' : 'No summary available.')}</p>
          {call.commitment && <div className="commitment"><span>Commitment</span><strong>{[call.commitment.amount ? inr(call.commitment.amount) : null, call.commitment.promiseDate ? `by ${fmtDate(call.commitment.promiseDate)}` : null].filter(Boolean).join(' ') || '—'}</strong><span>{call.commitment.note}</span></div>}
          <h3>Conversation transcript {active && <span className="live-dot">Live</span>}</h3>
          <div className="transcript">
            {call.transcript?.length
              ? call.transcript.map((t, i) => <div key={i} className={`message ${t.role === 'agent' ? 'agent-msg' : 'customer-msg'}`}><small>{t.role === 'agent' ? 'Agent' : 'Customer'}</small><p>{t.text}</p></div>)
              : <p className="empty-transcript">No transcript was recorded for this call.</p>}
          </div>
        </>}
      </aside>
    </div>
  );
}
