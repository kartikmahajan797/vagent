// Minimal RFC-4180 style CSV parser (handles quotes, commas and newlines inside quotes).
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', inQuotes = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(c => c.trim())) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some(c => c.trim())) rows.push(row);
  return rows;
}

const HEADERS: Record<'name' | 'phone' | 'amount' | 'dueDate', string[]> = {
  name: ['name', 'customer', 'customer name', 'full name', 'naam'],
  phone: ['phone', 'phone number', 'mobile', 'mobile number', 'number', 'contact', 'contact number'],
  amount: ['amount', 'outstanding', 'outstanding amount', 'due amount', 'balance', 'pending amount'],
  dueDate: ['due', 'due date', 'duedate', 'date'],
};

export type ImportRow = { name: string; phone: string; amount: number; dueDate?: string };

// Convert parsed CSV into customer rows. Accepts common header names, or no header (name, phone, amount, due date).
export function csvToCustomers(rows: string[][]): { customers: ImportRow[]; missingColumns: string[] } {
  if (!rows.length) return { customers: [], missingColumns: ['name', 'phone'] };
  const head = rows[0].map(h => h.trim().toLowerCase());
  const find = (k: keyof typeof HEADERS) => head.findIndex(h => HEADERS[k].includes(h));
  let idx = { name: find('name'), phone: find('phone'), amount: find('amount'), dueDate: find('dueDate') };
  let body = rows.slice(1);
  if (idx.name < 0 && idx.phone < 0) { idx = { name: 0, phone: 1, amount: 2, dueDate: 3 }; body = rows; }
  const missingColumns = (['name', 'phone'] as const).filter(k => idx[k] < 0);
  if (missingColumns.length) return { customers: [], missingColumns };
  const customers = body.map(r => ({
    name: (r[idx.name] || '').trim(),
    phone: (r[idx.phone] || '').trim(),
    amount: Math.max(0, Math.round(Number(String(idx.amount >= 0 ? r[idx.amount] ?? '' : '').replace(/[₹,\s]|rs\.?/gi, '')) || 0)),
    dueDate: idx.dueDate >= 0 ? normalizeDate((r[idx.dueDate] || '').trim()) : undefined,
  })).filter(c => c.name || c.phone);
  return { customers, missingColumns: [] };
}

// Accept YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY (Indian format) or anything Date can parse.
function normalizeDate(s: string): string | undefined {
  if (!s) return undefined;
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10);
}

export const SAMPLE_CSV = 'name,phone,amount,due date\nAarav Sharma,9876543210,12500,15/12/2026\nPriya Kapoor,+91 98111 22098,8200,2026-12-20\n';
