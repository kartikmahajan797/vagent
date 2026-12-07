import type { Request, Response, NextFunction } from 'express';
import { createHash } from 'node:crypto';
import { prisma } from '../lib/prisma.js';

export type AuthRequest = Request & { auth?: { userId: string; workspaceId: string; role: string } };

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.session as string | undefined;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  const session = await prisma.session.findUnique({
    where: { tokenHash: createHash('sha256').update(token).digest('hex') },
    include: { user: { include: { memberships: true } } },
  });
  if (!session || session.expiresAt < new Date()) {
    if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const requested = req.header('x-workspace-id');
  const workspaceId = requested || session.user.memberships[0]?.workspaceId;
  const membership = session.user.memberships.find(m => m.workspaceId === workspaceId);
  if (!membership) return res.status(403).json({ error: 'Workspace access denied' });
  req.auth = { userId: session.userId, workspaceId: membership.workspaceId, role: membership.role };
  next();
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}
