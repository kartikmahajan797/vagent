import { Router, type Response } from 'express';
import argon2 from 'argon2';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { rateLimit } from '../lib/rateLimit.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

export const authRouter = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
const SESSION_MS = 7 * 864e5;

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.email().transform(e => e.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  workspaceName: z.string().trim().min(2).max(80).optional(),
});
const loginSchema = z.object({ email: z.email().transform(e => e.toLowerCase()), password: z.string().min(1).max(200) });

const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

async function setSession(res: Response, userId: string) {
  const token = randomBytes(32).toString('hex');
  await prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_MS) } });
  res.cookie('session', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: SESSION_MS, path: '/' });
}

function firstIssue(err: z.ZodError) { return err.issues[0]?.message || 'Invalid input'; }

async function profile(userId: string, activeWorkspaceId?: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { memberships: { include: { workspace: true } } } });
  if (!user) return null;
  const workspaces = user.memberships.map(m => ({ id: m.workspace.id, name: m.workspace.name, role: m.role }));
  return { id: user.id, name: user.name, email: user.email, activeWorkspaceId: activeWorkspaceId ?? workspaces[0]?.id ?? null, workspaces };
}

authRouter.post('/signup', authLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: firstIssue(parsed.error) });
  const { name, email, password, workspaceName } = parsed.data;
  if (await prisma.user.findUnique({ where: { email } })) return res.status(409).json({ error: 'Email already registered' });
  const user = await prisma.user.create({
    data: {
      name, email, passwordHash: await argon2.hash(password),
      memberships: { create: { role: 'OWNER', workspace: { create: { name: workspaceName || `${name.split(' ')[0]}'s Workspace` } } } },
    },
  });
  await setSession(res, user.id);
  res.status(201).json(await profile(user.id));
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email and password' });
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await argon2.verify(user.passwordHash, parsed.data.password))) return res.status(401).json({ error: 'Invalid email or password' });
  await setSession(res, user.id);
  res.json(await profile(user.id));
});

authRouter.post('/logout', async (req, res) => {
  const token = req.cookies?.session as string | undefined;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  res.clearCookie('session', { path: '/' });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  const p = await profile(req.auth!.userId, req.auth!.workspaceId);
  if (!p) return res.status(404).json({ error: 'User not found' });
  res.json(p);
});
