import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { normalizePhone } from '../lib/phone.js';
import { getProviderConfig } from '../lib/providers.js';
import { sarvamChat } from '../lib/sarvam.js';
import { enqueueCalls, publicUrl } from '../lib/dialer.js';
import { buildSystemPrompt, fillTemplate, splitEnd, toChatMessages } from '../lib/agentPrompt.js';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.js';

export const resourceRouter = Router();
resourceRouter.use(requireAuth);

const WRITE = requireRole('OWNER', 'ADMIN', 'MEMBER');
const ADMIN = requireRole('OWNER', 'ADMIN');
const ws = (req: AuthRequest) => req.auth!.workspaceId;
const bad = (err: z.ZodError) => ({ error: err.issues[0] ? `${err.issues[0].path.join('.') || 'input'}: ${err.issues[0].message}` : 'Invalid input' });

const dateString = z.string().trim().refine(s => !s || !isNaN(new Date(s).getTime()), 'Invalid date');
const toDate = (s?: string | null) => (s ? new Date(s) : null);
const phoneField = z.string().trim().transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) { ctx.addIssue({ code: 'custom', message: 'Invalid phone number' }); return z.NEVER; }
  return p;
});

/* ---------------- Workspace ---------------- */
resourceRouter.get('/workspace', async (req: AuthRequest, res) => {
  const w = await prisma.workspace.findUnique({ where: { id: ws(req) } });
  res.json({ ...w, role: req.auth!.role });
});
resourceRouter.patch('/workspace', ADMIN, async (req: AuthRequest, res) => {
  const p = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    timezone: z.string().trim().min(2).max(60).optional(),
    supportEmail: z.union([z.email(), z.literal('')]).optional(),
    supportPhone: z.string().trim().max(30).optional(),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json(bad(p.error));
  const data = { ...p.data, supportEmail: p.data.supportEmail === '' ? null : p.data.supportEmail };
  res.json(await prisma.workspace.update({ where: { id: ws(req) }, data }));
});

/* ---------------- Stats ---------------- */
resourceRouter.get('/stats', async (req: AuthRequest, res) => {
  const workspaceId = ws(req);
  const [byStatus, minutes, customers] = await Promise.all([
    prisma.call.groupBy({ by: ['status'], where: { workspaceId }, _count: true }),
    prisma.call.aggregate({ where: { workspaceId }, _sum: { durationSeconds: true } }),
    prisma.customer.count({ where: { workspaceId } }),
  ]);
  const count = (s: string[]) => byStatus.filter(b => s.includes(b.status)).reduce((a, b) => a + b._count, 0);
  const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - 6);
  const recent = await prisma.call.findMany({ where: { workspaceId, createdAt: { gte: since } }, select: { createdAt: true } });
  const activity = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(since); d.setDate(since.getDate() + i);
    const next = new Date(d); next.setDate(d.getDate() + 1);
    return { day: d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }), calls: recent.filter(c => c.createdAt >= d && c.createdAt < next).length };
  });
  res.json({
    totalCalls: byStatus.reduce((a, b) => a + b._count, 0),
    completed: count(['COMPLETED']),
    failed: count(['FAILED', 'NO_ANSWER', 'BUSY', 'CANCELLED']),
    inProgress: count(['QUEUED', 'RINGING', 'IN_PROGRESS']),
    minutes: Math.round((minutes._sum.durationSeconds ?? 0) / 60),
    customers,
    activity,
  });
});

/* ---------------- Customers ---------------- */
const customerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: phoneField,
  amount: z.coerce.number().int().nonnegative().max(1e10).default(0),
  dueDate: dateString.optional().nullable(),
  status: z.enum(['OVERDUE', 'DUE_SOON', 'PAID']).optional(),
});
function inferStatus(amount: number, due: Date | null): 'OVERDUE' | 'DUE_SOON' | 'PAID' {
  if (amount <= 0) return 'PAID';
  return due && due < new Date() ? 'OVERDUE' : 'DUE_SOON';
}

resourceRouter.get('/customers', async (req: AuthRequest, res) => {
  const search = String(req.query.search || '').trim();
  const where: Prisma.CustomerWhereInput = { workspaceId: ws(req), ...(search ? { OR: [{ name: { contains: search, mode: 'insensitive' } }, { phone: { contains: search.replace(/\s/g, '') } }] } : {}) };
  const [items, total] = await Promise.all([
    prisma.customer.findMany({ where, orderBy: { createdAt: 'desc' }, take: 500, include: { calls: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true, createdAt: true } } } }),
    prisma.customer.count({ where }),
  ]);
  res.json({ items: items.map(({ calls, ...c }) => ({ ...c, lastCall: calls[0] ?? null })), total });
});

resourceRouter.post('/customers', WRITE, async (req: AuthRequest, res) => {
  const p = customerSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json(bad(p.error));
  const due = toDate(p.data.dueDate);
  try {
    const c = await prisma.customer.create({ data: { workspaceId: ws(req), name: p.data.name, phone: p.data.phone, outstandingAmount: p.data.amount, dueDate: due, status: p.data.status ?? inferStatus(p.data.amount, due) } });
    res.status(201).json(c);
  } catch (e: any) {
    if (e?.code === 'P2002') return res.status(409).json({ error: 'A customer with this phone number already exists' });
    throw e;
  }
});

resourceRouter.post('/customers/import', WRITE, async (req: AuthRequest, res) => {
  const rows = z.array(z.record(z.string(), z.unknown())).min(1).max(5000).safeParse(req.body?.customers);
  if (!rows.success) return res.status(400).json({ error: 'Send { customers: [...] } with 1-5000 rows' });
  let created = 0, updated = 0;
  const errors: { row: number; error: string }[] = [];
  for (const [i, raw] of rows.data.entries()) {
    const p = customerSchema.safeParse(raw);
    if (!p.success) { errors.push({ row: i + 1, error: bad(p.error).error }); continue; }
    const due = toDate(p.data.dueDate);
    const data = { name: p.data.name, outstandingAmount: p.data.amount, dueDate: due, status: p.data.status ?? inferStatus(p.data.amount, due) };
    const existing = await prisma.customer.findUnique({ where: { workspaceId_phone: { workspaceId: ws(req), phone: p.data.phone } }, select: { id: true } });
    if (existing) { await prisma.customer.update({ where: { id: existing.id }, data }); updated++; }
    else { await prisma.customer.create({ data: { ...data, workspaceId: ws(req), phone: p.data.phone } }); created++; }
  }
  res.json({ created, updated, skipped: errors.length, errors: errors.slice(0, 50) });
});

resourceRouter.patch('/customers/:id', WRITE, async (req: AuthRequest, res) => {
  const p = customerSchema.partial().safeParse(req.body);
  if (!p.success) return res.status(400).json(bad(p.error));
  const { amount, dueDate, ...rest } = p.data;
  const data: Prisma.CustomerUpdateManyMutationInput = { ...rest, ...(amount !== undefined ? { outstandingAmount: amount } : {}), ...(dueDate !== undefined ? { dueDate: toDate(dueDate) } : {}) };
  try {
    const r = await prisma.customer.updateMany({ where: { id: String(req.params.id), workspaceId: ws(req) }, data });
    if (!r.count) return res.status(404).json({ error: 'Customer not found' });
    res.json(await prisma.customer.findUnique({ where: { id: String(req.params.id) } }));
  } catch (e: any) {
    if (e?.code === 'P2002') return res.status(409).json({ error: 'A customer with this phone number already exists' });
    throw e;
  }
});

resourceRouter.delete('/customers/:id', ADMIN, async (req: AuthRequest, res) => {
  const r = await prisma.customer.deleteMany({ where: { id: String(req.params.id), workspaceId: ws(req) } });
  if (!r.count) return res.status(404).json({ error: 'Customer not found' });
  res.json({ ok: true });
});

/* ---------------- Voice agents ---------------- */
const agentSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).default(''),
  language: z.enum(['English', 'Hindi', 'Hinglish']),
  voice: z.string().trim().min(1).max(60),
  welcomeMessage: z.string().trim().max(500).default(''),
  systemPrompt: z.string().trim().max(6000).default(''),
  status: z.enum(['ACTIVE', 'PAUSED']).default('ACTIVE'),
});

resourceRouter.get('/agents', async (req: AuthRequest, res) => {
  res.json({ items: await prisma.voiceAgent.findMany({ where: { workspaceId: ws(req) }, orderBy: { createdAt: 'desc' }, include: { _count: { select: { calls: true } } } }) });
});

resourceRouter.post('/agents', WRITE, async (req: AuthRequest, res) => {
  const p = agentSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json(bad(p.error));
  res.status(201).json(await prisma.voiceAgent.create({ data: { ...p.data, workspaceId: ws(req) } }));
});

resourceRouter.patch('/agents/:id', WRITE, async (req: AuthRequest, res) => {
  // Explicit whitelist: workspaceId / id can never be changed from the client.
  const p = agentSchema.partial().safeParse(req.body);
  if (!p.success) return res.status(400).json(bad(p.error));
  const r = await prisma.voiceAgent.updateMany({ where: { id: String(req.params.id), workspaceId: ws(req) }, data: p.data });
  if (!r.count) return res.status(404).json({ error: 'Agent not found' });
  res.json(await prisma.voiceAgent.findUnique({ where: { id: String(req.params.id) } }));
});

resourceRouter.delete('/agents/:id', ADMIN, async (req: AuthRequest, res) => {
  const r = await prisma.voiceAgent.deleteMany({ where: { id: String(req.params.id), workspaceId: ws(req) } });
  if (!r.count) return res.status(404).json({ error: 'Agent not found' });
  res.json({ ok: true });
});

// Text chat with an agent (uses the same prompt as a real call) — test without a phone.
resourceRouter.post('/agents/:id/test-chat', async (req: AuthRequest, res) => {
  const p = z.object({
    messages: z.array(z.object({ role: z.enum(['agent', 'customer']), text: z.string().trim().min(1).max(1000) })).max(40),
    customerId: z.string().optional(),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json(bad(p.error));
  const [agent, workspace, sarvam] = await Promise.all([
    prisma.voiceAgent.findFirst({ where: { id: String(req.params.id), workspaceId: ws(req) } }),
    prisma.workspace.findUnique({ where: { id: ws(req) } }),
    getProviderConfig(ws(req), 'sarvam'),
  ]);
  if (!agent || !workspace) return res.status(404).json({ error: 'Agent not found' });
  if (!sarvam) return res.status(400).json({ error: 'Connect Sarvam AI in Settings first' });
  const customer = p.data.customerId ? await prisma.customer.findFirst({ where: { id: p.data.customerId, workspaceId: ws(req) } }) : null;
  const welcome = fillTemplate(agent.welcomeMessage, { customer, business: workspace.name });
  if (!p.data.messages.length) return res.json({ reply: welcome || 'Hello!', ended: false });
  try {
    const reply = await sarvamChat(sarvam.apiKey, toChatMessages(buildSystemPrompt(agent, workspace, customer), welcome, p.data.messages), { timeoutMs: 20000 });
    const { text, ended } = splitEnd(reply);
    res.json({ reply: text, ended });
  } catch (e: any) {
    res.status(502).json({ error: `Sarvam: ${e?.message ?? 'request failed'}` });
  }
});

/* ---------------- Calls ---------------- */
const STATUS_FILTERS: Record<string, Prisma.CallWhereInput['status']> = {
  Completed: 'COMPLETED', Failed: { in: ['FAILED', 'CANCELLED'] }, 'No Answer': 'NO_ANSWER', Busy: 'BUSY', Active: { in: ['QUEUED', 'RINGING', 'IN_PROGRESS'] },
};

resourceRouter.get('/calls', async (req: AuthRequest, res) => {
  const filter = typeof req.query.status === 'string' ? STATUS_FILTERS[req.query.status] : undefined;
  const items = await prisma.call.findMany({
    where: { workspaceId: ws(req), ...(filter ? { status: filter } : {}) },
    include: { customer: { select: { id: true, name: true } }, agent: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' }, take: 200,
  });
  res.json({ items });
});

resourceRouter.get('/calls/:id', async (req: AuthRequest, res) => {
  const call = await prisma.call.findFirst({ where: { id: String(req.params.id), workspaceId: ws(req) }, include: { customer: true, agent: true } });
  if (!call) return res.status(404).json({ error: 'Call not found' });
  const commitment = await prisma.commitment.findFirst({ where: { callId: call.id }, orderBy: { createdAt: 'desc' } });
  res.json({ ...call, commitment });
});

// Start outbound calls: one customer, a selection, or every unpaid customer.
resourceRouter.post('/calls', WRITE, async (req: AuthRequest, res) => {
  const p = z.object({
    agentId: z.string().min(1),
    customerIds: z.array(z.string()).max(5000).optional(),
    allUnpaid: z.boolean().optional(),
  }).refine(d => d.allUnpaid || (d.customerIds && d.customerIds.length), 'Select at least one customer').safeParse(req.body);
  if (!p.success) return res.status(400).json(bad(p.error));
  const workspaceId = ws(req);
  const agent = await prisma.voiceAgent.findFirst({ where: { id: p.data.agentId, workspaceId } });
  if (!agent) return res.status(404).json({ error: 'Agent not found' });
  if (agent.status !== 'ACTIVE') return res.status(400).json({ error: 'This agent is paused. Activate it first.' });
  if (!publicUrl()) return res.status(400).json({ error: 'Backend PUBLIC_URL is not set. Run ngrok and set PUBLIC_URL in backend/.env (see README).' });
  const [twilio, sarvam] = await Promise.all([getProviderConfig(workspaceId, 'twilio'), getProviderConfig(workspaceId, 'sarvam')]);
  if (!twilio) return res.status(400).json({ error: 'Connect Twilio in Settings → Telephony first' });
  if (!sarvam) return res.status(400).json({ error: 'Connect Sarvam AI in Settings first' });

  const customers = await prisma.customer.findMany({
    where: { workspaceId, ...(p.data.allUnpaid ? { status: { not: 'PAID' } } : { id: { in: p.data.customerIds } }) },
    select: { id: true, phone: true },
  });
  if (!customers.length) return res.status(400).json({ error: 'No matching customers to call' });
  const calls = await prisma.$transaction(customers.map(c => prisma.call.create({ data: { workspaceId, customerId: c.id, agentId: agent.id, phone: c.phone, status: 'QUEUED' }, select: { id: true } })));
  enqueueCalls(calls.map(c => c.id));
  res.status(202).json({ queued: calls.length, callIds: calls.map(c => c.id) });
});
