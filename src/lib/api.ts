export const API_URL = (
  process.env.NODE_ENV === 'development'
    ? process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
    : ''
).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function api<T = unknown>(path: string, options: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = options;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      credentials: 'include',
      headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(headers || {}) },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(`Cannot reach the backend${API_URL ? ` at ${API_URL}` : ''}. Is it running?`, 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error || `Request failed (${res.status})`, res.status);
  return data as T;
}

/* ---------- Types returned by the backend ---------- */
export type Role = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
export type User = { id: string; name: string; email: string; activeWorkspaceId: string | null; workspaces: { id: string; name: string; role: Role }[] };
export type Workspace = { id: string; name: string; timezone: string; supportEmail: string | null; supportPhone: string | null; role: Role };
export type AgentStatus = 'ACTIVE' | 'PAUSED';
export type Language = 'English' | 'Hindi' | 'Hinglish';
export type Agent = { id: string; name: string; description: string; language: Language; voice: string; status: AgentStatus; welcomeMessage: string; systemPrompt: string; createdAt: string; _count?: { calls: number } };
export type CustomerStatus = 'OVERDUE' | 'DUE_SOON' | 'PAID';
export type CallStatus = 'QUEUED' | 'RINGING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'NO_ANSWER' | 'BUSY' | 'CANCELLED';
export type Customer = { id: string; name: string; phone: string; outstandingAmount: number; dueDate: string | null; status: CustomerStatus; lastCall: { status: CallStatus; createdAt: string } | null };
export type TranscriptTurn = { role: 'agent' | 'customer'; text: string; at?: string };
export type Call = {
  id: string; phone: string; status: CallStatus; durationSeconds: number; summary: string | null; error: string | null;
  transcript: TranscriptTurn[] | null; createdAt: string; startedAt: string | null; endedAt: string | null;
  customer: { id: string; name: string } | null; agent: { id: string; name: string } | null;
  commitment?: { amount: number | null; promiseDate: string | null; note: string } | null;
};
export type Stats = { totalCalls: number; completed: number; failed: number; inProgress: number; minutes: number; customers: number; activity: { day: string; calls: number }[] };
export type ProviderState = { configured: boolean; connected: boolean; lastTestedAt: string | null };
export type Integrations = { sarvam: ProviderState; twilio: ProviderState & { fromNumber: string | null; accountSid: string | null }; publicUrl: string | null };
