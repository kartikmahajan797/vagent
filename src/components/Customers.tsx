'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, Pencil, Phone, PhoneCall, Plus, Search, Trash2, Upload } from 'lucide-react';
import { api, type Agent, type Customer, type CustomerStatus } from '@/lib/api';
import { csvToCustomers, parseCsv, SAMPLE_CSV, type ImportRow } from '@/lib/csv';
import { Badge, EmptyState, Modal, callStatusLabel, callStatusTone, customerStatusLabel, customerStatusTone, fmtDate, inr } from './ui';
import type { Page } from './nav';

type Notify = (m: string, error?: boolean) => void;

export function Customers({ notify, go }: { notify: Notify; go: (p: Page) => void }) {
  const [items, setItems] = useState<Customer[] | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Customer | null | 'new'>(null);
  const [importing, setImporting] = useState(false);
  const [calling, setCalling] = useState<{ ids: string[]; allUnpaid?: boolean } | null>(null);

  const load = useCallback((search = '') =>
    api<{ items: Customer[] }>(`/api/v1/workspaces/customers?search=${encodeURIComponent(search)}`).then(r => setItems(r.items)).catch(e => notify(e.message, true)), [notify]);

  // Debounced search on the server.
  useEffect(() => { const t = setTimeout(() => load(query), 250); return () => clearTimeout(t); }, [query, load]);

  const toggle = (id: string) => setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allChecked = !!items?.length && items.every(c => selected.has(c.id));

  async function remove(c: Customer) {
    if (!window.confirm(`Delete ${c.name}?`)) return;
    try { await api(`/api/v1/workspaces/customers/${c.id}`, { method: 'DELETE' }); notify(`${c.name} deleted`); setSelected(s => { const n = new Set(s); n.delete(c.id); return n; }); load(query); }
    catch (e) { notify((e as Error).message, true); }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div><p className="eyebrow">CONTACTS</p><h1>Customers</h1></div>
        <div className="actions">
          <button className="secondary" onClick={() => setImporting(true)}><Upload size={16} />Import CSV</button>
          <button className="secondary" onClick={() => setEditing('new')}><Plus size={17} />Add Customer</button>
          <button className="primary" onClick={() => setCalling({ ids: [], allUnpaid: true })}><PhoneCall size={16} />Call all unpaid</button>
        </div>
      </div>
      <section className="card">
        <div className="card-head table-toolbar">
          <div className="search"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or phone..." aria-label="Search customers" /></div>
          {selected.size > 0
            ? <div className="actions"><span className="result-count">{selected.size} selected</span><button className="primary small" onClick={() => setCalling({ ids: [...selected] })}><PhoneCall size={15} />Call selected</button></div>
            : <span className="result-count">{items?.length ?? 0} customers</span>}
        </div>
        {items && !items.length ? (
          <EmptyState title={query ? 'No matching customers' : 'No customers yet'} text={query ? 'Try another search.' : 'Upload your list as a CSV (name, phone, amount, due date) to start calling.'} action={!query && <button className="primary" onClick={() => setImporting(true)}><Upload size={16} />Import CSV</button>} />
        ) : (
          <div className="table-wrap"><table className="customers-table"><thead><tr>
            <th className="check-col"><input type="checkbox" aria-label="Select all" checked={allChecked} onChange={() => setSelected(allChecked ? new Set() : new Set(items?.map(c => c.id)))} /></th>
            <th>Customer Name</th><th>Phone Number</th><th>Outstanding</th><th>Due Date</th><th>Status</th><th>Last Call</th><th></th>
          </tr></thead><tbody>
            {items?.map(c => (
              <tr key={c.id}>
                <td className="check-col"><input type="checkbox" aria-label={`Select ${c.name}`} checked={selected.has(c.id)} onChange={() => toggle(c.id)} /></td>
                <td><div className="customer"><div className="customer-avatar">{c.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}</div><strong>{c.name}</strong></div></td>
                <td>{c.phone}</td>
                <td><strong>{inr(c.outstandingAmount)}</strong></td>
                <td>{fmtDate(c.dueDate)}</td>
                <td><Badge tone={customerStatusTone[c.status]}>{customerStatusLabel[c.status]}</Badge></td>
                <td>{c.lastCall ? <Badge tone={callStatusTone[c.lastCall.status]}>{callStatusLabel[c.lastCall.status]}</Badge> : <small>Never</small>}</td>
                <td><div className="row-actions">
                  <button className="icon-btn" onClick={() => setCalling({ ids: [c.id] })} aria-label={`Call ${c.name}`} title="Call now"><Phone size={15} /></button>
                  <button className="icon-btn" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}><Pencil size={15} /></button>
                  <button className="icon-btn danger" onClick={() => remove(c)} aria-label={`Delete ${c.name}`}><Trash2 size={15} /></button>
                </div></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </section>

      {editing && <CustomerModal customer={editing === 'new' ? null : editing} notify={notify} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); notify('Customer saved'); load(query); }} />}
      {importing && <ImportModal notify={notify} onClose={() => setImporting(false)} onDone={() => { setImporting(false); load(query); }} />}
      {calling && <StartCallModal target={calling} notify={notify} onClose={() => setCalling(null)} onStarted={() => { setCalling(null); setSelected(new Set()); go('Call History'); }} go={go} />}
    </div>
  );
}

function CustomerModal({ customer, onClose, onSaved, notify }: { customer: Customer | null; onClose: () => void; onSaved: () => void; notify: Notify }) {
  const [form, setForm] = useState({
    name: customer?.name ?? '', phone: customer?.phone ?? '', amount: String(customer?.outstandingAmount ?? ''),
    dueDate: customer?.dueDate ? customer.dueDate.slice(0, 10) : '', status: (customer?.status ?? '') as CustomerStatus | '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const body = { name: form.name, phone: form.phone, amount: Number(form.amount || 0), dueDate: form.dueDate || null, ...(form.status ? { status: form.status } : {}) };
      await api(customer ? `/api/v1/workspaces/customers/${customer.id}` : '/api/v1/workspaces/customers', { method: customer ? 'PATCH' : 'POST', json: body });
      onSaved();
    } catch (err) { notify((err as Error).message, true); }
    finally { setBusy(false); }
  }

  return (
    <Modal small eyebrow={customer ? 'EDIT CONTACT' : 'NEW CONTACT'} title={customer ? 'Edit Customer' : 'Add Customer'} onClose={onClose}>
      <form className="form-stack" onSubmit={submit}>
        <label>Customer Name<input required value={form.name} onChange={set('name')} placeholder="Full name" /></label>
        <label>Phone Number<input required value={form.phone} onChange={set('phone')} placeholder="+91 98765 43210" inputMode="tel" /></label>
        <label>Outstanding Amount (₹)<input type="number" min={0} value={form.amount} onChange={set('amount')} placeholder="0" /></label>
        <label>Due Date<input type="date" value={form.dueDate} onChange={set('dueDate')} /></label>
        <label>Status<select value={form.status} onChange={set('status')}><option value="">Automatic (from amount & due date)</option><option value="OVERDUE">Overdue</option><option value="DUE_SOON">Due Soon</option><option value="PAID">Paid</option></select></label>
        <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button type="submit" className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save Customer'}</button></div>
      </form>
    </Modal>
  );
}

function ImportModal({ onClose, onDone, notify }: { onClose: () => void; onDone: () => void; notify: Notify }) {
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(''); setFileName(file.name);
    const { customers, missingColumns } = csvToCustomers(parseCsv(await file.text()));
    if (missingColumns.length) { setRows(null); setError(`Missing column(s): ${missingColumns.join(', ')}. First row should be headers like: name, phone, amount, due date`); return; }
    if (!customers.length) { setRows(null); setError('No rows found in this file.'); return; }
    if (customers.length > 5000) { setRows(null); setError('Max 5000 rows per import. Split the file.'); return; }
    setRows(customers);
  }

  async function upload() {
    if (!rows) return;
    setBusy(true);
    try {
      const r = await api<{ created: number; updated: number; skipped: number; errors: { row: number; error: string }[] }>('/api/v1/workspaces/customers/import', { method: 'POST', json: { customers: rows } });
      notify(`Imported: ${r.created} new, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped` : ''}`, r.skipped > 0 && r.created + r.updated === 0);
      if (r.errors.length) setError(r.errors.slice(0, 5).map(e => `Row ${e.row}: ${e.error}`).join('\n'));
      else onDone();
      if (r.created + r.updated > 0 && r.errors.length) setRows(null);
    } catch (e) { notify((e as Error).message, true); }
    finally { setBusy(false); }
  }

  function downloadSample() {
    const url = URL.createObjectURL(new Blob([SAMPLE_CSV], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'customers-sample.csv' });
    a.click(); URL.revokeObjectURL(url);
  }

  return (
    <Modal eyebrow="BULK UPLOAD" title="Import customers from CSV" onClose={onClose}>
      <div className="form-stack">
        <p className="subtext">Columns: <b>name</b>, <b>phone</b>, amount, due date. 10-digit numbers get +91 automatically. Existing phone numbers are updated, not duplicated. Excel: File → Save As → CSV.</p>
        <div className="dropzone" onClick={() => fileRef.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
          <Upload size={20} /><strong>{fileName || 'Click or drop a .csv file here'}</strong>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={e => onFile(e.target.files?.[0])} />
        </div>
        <button type="button" className="text-btn" onClick={downloadSample}><Download size={13} />Download sample CSV</button>
        {rows && (
          <div className="table-wrap preview"><table><thead><tr><th>Name</th><th>Phone</th><th>Amount</th><th>Due</th></tr></thead>
            <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}><td>{r.name}</td><td>{r.phone}</td><td>{inr(r.amount)}</td><td>{r.dueDate ?? '—'}</td></tr>)}</tbody></table>
            <p className="subtext">{rows.length} rows ready{rows.length > 5 ? ' (showing first 5)' : ''}</p>
          </div>
        )}
        {error && <p className="form-error" style={{ whiteSpace: 'pre-line' }}>{error}</p>}
        <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Close</button><button type="button" className="primary" disabled={!rows || busy} onClick={upload}>{busy ? 'Importing…' : `Import ${rows?.length ?? ''} customers`}</button></div>
      </div>
    </Modal>
  );
}

function StartCallModal({ target, onClose, onStarted, notify, go }: { target: { ids: string[]; allUnpaid?: boolean }; onClose: () => void; onStarted: () => void; notify: Notify; go: (p: Page) => void }) {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [agentId, setAgentId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ items: Agent[] }>('/api/v1/workspaces/agents').then(r => {
      const active = r.items.filter(a => a.status === 'ACTIVE');
      setAgents(active); setAgentId(active[0]?.id ?? '');
    }).catch(e => notify(e.message, true));
  }, [notify]);

  async function start() {
    setBusy(true);
    try {
      const r = await api<{ queued: number }>('/api/v1/workspaces/calls', { method: 'POST', json: { agentId, ...(target.allUnpaid ? { allUnpaid: true } : { customerIds: target.ids }) } });
      notify(`${r.queued} call${r.queued === 1 ? '' : 's'} queued`);
      onStarted();
    } catch (e) { notify((e as Error).message, true); }
    finally { setBusy(false); }
  }

  const who = target.allUnpaid ? 'all customers who have not paid' : `${target.ids.length} customer${target.ids.length === 1 ? '' : 's'}`;
  return (
    <Modal small eyebrow="OUTBOUND CALL" title="Start calling" onClose={onClose}>
      <div className="form-stack">
        <p className="subtext">The AI agent will phone {who}. Calls run a few at a time; watch progress in Call History.</p>
        {agents && !agents.length
          ? <p className="form-error">No active voice agents. <button className="text-btn inline" onClick={() => go('Voice Agents')}>Create or activate one</button></p>
          : <label>Voice agent<select value={agentId} onChange={e => setAgentId(e.target.value)}>{agents?.map(a => <option key={a.id} value={a.id}>{a.name} · {a.language}</option>)}</select></label>}
        <div className="modal-actions"><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!agentId || busy} onClick={start}><PhoneCall size={15} />{busy ? 'Starting…' : 'Start calls'}</button></div>
      </div>
    </Modal>
  );
}
