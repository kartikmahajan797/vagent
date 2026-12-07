import type { Request, Response, NextFunction } from 'express';

// Small in-memory fixed-window limiter (per IP). Good enough for a single instance.
export function rateLimit({ windowMs, max }: { windowMs: number; max: number }) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const id = req.ip || 'unknown';
    const entry = hits.get(id);
    if (!entry || entry.reset < now) { hits.set(id, { count: 1, reset: now + windowMs }); return next(); }
    entry.count++;
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.reset - now) / 1000));
      return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
    }
    if (hits.size > 10000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    next();
  };
}
