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

const DAY_MS = 24 * 60 * 60 * 1000;
const aiDailyUserUsage = new Map<string, { dayKey: string; count: number }>();
const inFlightAiUsers = new Set<string>();
let aiDailyGlobalUsage = { dayKey: '', count: 0 };

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function aiAbuseGuard(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const uid = req.user?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Authentication token is required.' });
    return;
  }

  if (inFlightAiUsers.has(uid)) {
    res.setHeader('Retry-After', '5');
    res.status(429).json({
      error: 'Please wait for your previous AI answer to finish.',
    });
    return;
  }

  const dayKey = getUtcDayKey();
  if (aiDailyGlobalUsage.dayKey !== dayKey) {
    aiDailyGlobalUsage = { dayKey, count: 0 };
    aiDailyUserUsage.clear();
  }

  const perUserCap = Math.max(5, Number(process.env.AI_DAILY_USER_LIMIT) || 40);
  const globalCap = Math.max(50, Number(process.env.AI_DAILY_GLOBAL_LIMIT) || 2000);

  if (aiDailyGlobalUsage.count >= globalCap) {
    res.setHeader('Retry-After', '3600');
    res.status(429).json({
      error: 'Daily AI coach capacity has been reached. Please try again tomorrow.',
    });
    return;
  }

  const currentUser = aiDailyUserUsage.get(uid);
  const userCount = currentUser && currentUser.dayKey === dayKey ? currentUser.count : 0;
  if (userCount >= perUserCap) {
    const msLeft = DAY_MS - (Date.now() % DAY_MS);
    res.setHeader('Retry-After', String(Math.max(60, Math.ceil(msLeft / 1000))));
    res.status(429).json({
      error: `Daily AI limit (${perUserCap} questions/day) reached. Practice quizzes and mock exams remain unlimited.`,
    });
    return;
  }

  aiDailyUserUsage.set(uid, { dayKey, count: userCount + 1 });
  aiDailyGlobalUsage.count += 1;
  inFlightAiUsers.add(uid);

  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      inFlightAiUsers.delete(uid);
    }
  };
  res.on('finish', release);
  res.on('close', release);
  next();
}
