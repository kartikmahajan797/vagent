'use client';

import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CallStatus, CustomerStatus } from '@/lib/api';

export const cx = (...x: (string | false | null | undefined)[]) => x.filter(Boolean).join(' ');

type Tone = 'green' | 'red' | 'amber' | 'neutral' | 'blue';
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={cx('badge', `badge-${tone}`)}>{children}</span>;
}

export function Modal({ eyebrow, title, onClose, children, small }: { eyebrow: string; title: string; onClose: () => void; children: ReactNode; small?: boolean }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={cx('modal', small && 'small-modal')} role="dialog" aria-modal="true" aria-label={title} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={17} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <div className="empty-state"><strong>{title}</strong><p>{text}</p>{action}</div>;
}

export const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
export const fmtDate = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const fmtDuration = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export const customerStatusLabel: Record<CustomerStatus, string> = { OVERDUE: 'Overdue', DUE_SOON: 'Due Soon', PAID: 'Paid' };
export const customerStatusTone: Record<CustomerStatus, Tone> = { OVERDUE: 'red', DUE_SOON: 'amber', PAID: 'green' };

export const callStatusLabel: Record<CallStatus, string> = {
  QUEUED: 'Queued', RINGING: 'Ringing', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed', FAILED: 'Failed', NO_ANSWER: 'No Answer', BUSY: 'Busy', CANCELLED: 'Cancelled',
};
export const callStatusTone: Record<CallStatus, Tone> = {
  QUEUED: 'neutral', RINGING: 'blue', IN_PROGRESS: 'blue', COMPLETED: 'green', FAILED: 'red', NO_ANSWER: 'amber', BUSY: 'amber', CANCELLED: 'neutral',
};
export const isActiveCall = (s: CallStatus) => s === 'QUEUED' || s === 'RINGING' || s === 'IN_PROGRESS';

export const VOICES = ['Riya · Warm', 'Neha · Soft', 'Arjun · Professional'];
export const LANGUAGES = ['Hinglish', 'Hindi', 'English'] as const;
