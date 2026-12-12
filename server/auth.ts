import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { NextFunction, Request, Response } from 'express';

function loadFirebaseProjectId(): string | undefined {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return undefined;
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') return undefined;
    return parsed.projectId;
  } catch {
    return undefined;
  }
}

function getFirebaseAdminAuth() {
  const projectId = loadFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

export async function requireVerifiedUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication token is required.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token || token.length > 8192) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }

    const adminAuth = getFirebaseAdminAuth();
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({
        error: 'Please verify your email address before performing this action.',
      });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

const MAX_RATE_BUCKETS = 10_000;
const rateBucket = new Map<string, number[]>();

function pruneRateBuckets(now: number, maxWindowMs: number) {
  if (rateBucket.size < MAX_RATE_BUCKETS) return;
  for (const [k, timestamps] of rateBucket.entries()) {
    const fresh = timestamps.filter((ts) => now - ts < maxWindowMs);
    if (fresh.length === 0) {
      rateBucket.delete(k);
    } else {
      rateBucket.set(k, fresh);
    }
    if (rateBucket.size < MAX_RATE_BUCKETS * 0.8) break;
  }
  if (rateBucket.size >= MAX_RATE_BUCKETS) {
    rateBucket.clear();
  }
}

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const now = Date.now();
    pruneRateBuckets(now, windowMs);

    const userKey = `u:${req.user?.uid ?? 'anon'}:${req.path}`;
    const ipKey = `ip:${req.ip ?? 'unknown'}:${req.path}`;

    const userHistory = (rateBucket.get(userKey) ?? []).filter((ts) => now - ts < windowMs);
    const ipHistory = (rateBucket.get(ipKey) ?? []).filter((ts) => now - ts < windowMs);

    const ipCap = Math.max(maxRequests * 3, maxRequests + 10);
    if (userHistory.length >= maxRequests || ipHistory.length >= ipCap) {
      const oldest = userHistory[0] ?? ipHistory[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }

    userHistory.push(now);
    ipHistory.push(now);
    rateBucket.set(userKey, userHistory);
    rateBucket.set(ipKey, ipHistory);
    next();
  };
}
