import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  aiAbuseGuard,
  rateLimit,
  requireVerifiedUser,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  sealExamSessionVault,
  unsealExamSessionVault,
} from './server/crypto.ts';
import { runAiTutor } from './server/gemini.ts';
import {
  getServerQuestionPool,
  RMC_QUESTION_KEYS,
} from './server/rmcQuestionBank.ts';

dotenv.config();

interface StoredExamQuestionKey {
  id: string;
  topicId: string;
  subtopic: string;
  questionText: string;
  options: string[];
  selectCount: number;
  correctIndices: number[];
  explanation: string;
  variantNote?: string;
  referenceUrl?: string;
  difficulty: string;
  needsReview?: boolean;
  sourceNote?: string;
}

interface ActiveExamSession {
  sessionId: string;
  userId: string;
  kind: 'MOCK_EXAM' | 'TOPIC_ASSESSMENT';
  title: string;
  startedAt: number;
  expiresAt: number;
  questions: StoredExamQuestionKey[];
}

const MAX_ACTIVE_SESSIONS_PER_USER = 5;
const MAX_STORED_SESSIONS = 2000;
const activeSessions = new Map<string, ActiveExamSession>();
const submittedSessionExpiries = new Map<string, number>();

function pruneExamCaches(now = Date.now()) {
  for (const [key, session] of activeSessions.entries()) {
    if (session.expiresAt < now) {
      activeSessions.delete(key);
    }
  }
  for (const [key, exp] of submittedSessionExpiries.entries()) {
    if (exp < now) {
      submittedSessionExpiries.delete(key);
    }
  }
  if (activeSessions.size > MAX_STORED_SESSIONS) {
    const excess = activeSessions.size - MAX_STORED_SESSIONS;
    let deleted = 0;
    for (const k of activeSessions.keys()) {
      activeSessions.delete(k);
      deleted += 1;
      if (deleted >= excess) break;
    }
  }
  if (submittedSessionExpiries.size > MAX_STORED_SESSIONS * 2) {
    submittedSessionExpiries.clear();
  }
}

function normalizeIndices(raw: unknown, maxLen: number): number[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<number>();
  for (const val of raw) {
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val < maxLen) {
      unique.add(val);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function sameSelection(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function shuffleWithMultiIndexMap(options: string[], correctIndices: number[]) {
  const correctSet = new Set(correctIndices);
  const indexed = shuffleArray(
    options.map((text, idx) => ({
      text,
      isCorrect: correctSet.has(idx),
    })),
  );
  const remappedCorrect: number[] = [];
  indexed.forEach((item, idx) => {
    if (item.isCorrect) remappedCorrect.push(idx);
  });
  return {
    options: indexed.map((item) => item.text),
    correctIndices: remappedCorrect,
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline browser hardening headers compatible with embedded preview & Firebase Auth popups
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'rmc-exam-accelerator' });
  });

  // Grade single or multi-select practice submission against hardcoded server bank
  app.post(
    '/api/practice/check',
    requireVerifiedUser,
    rateLimit(90, 60_000),
    (req: AuthenticatedRequest, res) => {
      try {
        const { questionId, selectedIndices, selectedIndex } = req.body ?? {};
        if (typeof questionId !== 'string' || questionId.length > 64) {
          res.status(400).json({ error: 'Valid questionId is required.' });
          return;
        }
        const question = getServerQuestionPool().find((q) => q.id === questionId);
        const key = RMC_QUESTION_KEYS[questionId];
        if (!question || !key) {
          res.status(404).json({ error: 'Question not found.' });
          return;
        }

        const normalizedSelected = Array.isArray(selectedIndices)
          ? normalizeIndices(selectedIndices, question.options.length)
          : typeof selectedIndex === 'number'
            ? normalizeIndices([selectedIndex], question.options.length)
            : [];

        if (normalizedSelected.length === 0) {
          res.status(400).json({ error: 'Select at least one option.' });
          return;
        }

        const expectedSorted = [...key.correctIndices].sort((a, b) => a - b);
        const isCorrect = sameSelection(normalizedSelected, expectedSorted);

        res.json({
          isCorrect,
          correctIndices: expectedSorted,
          explanation: key.explanation,
          variantNote: key.variantNote ?? '',
          referenceUrl: key.referenceUrl ?? '',
        });
      } catch {
        res.status(400).json({ error: 'Unable to verify answer.' });
      }
    },
  );

  // Start Mock Exam or Subject/Topic Test directly from server question pool
  app.post(
    '/api/exams/start',
    requireVerifiedUser,
    rateLimit(15, 60_000),
    (req: AuthenticatedRequest, res) => {
      try {
        const uid = req.user!.uid;
        const now = Date.now();
        pruneExamCaches(now);

        // Cap concurrent active sessions per user to prevent memory bloat
        let userSessionCount = 0;
        let oldestKey: string | null = null;
        let oldestStarted = Infinity;
        for (const [key, sess] of activeSessions.entries()) {
          if (sess.userId === uid) {
            userSessionCount += 1;
            if (sess.startedAt < oldestStarted) {
              oldestStarted = sess.startedAt;
              oldestKey = key;
            }
          }
        }
        if (userSessionCount >= MAX_ACTIVE_SESSIONS_PER_USER && oldestKey) {
          activeSessions.delete(oldestKey);
        }

        const {
          kind = 'MOCK_EXAM',
          title = 'RMC Timed Mock Test',
          timeLimitMinutes = 30,
          questionCount = 20,
          topicId,
          subjectId,
          randomizeOptions = false,
        } = req.body ?? {};

        let pool = getServerQuestionPool();
        if (typeof topicId === 'string' && topicId !== 'ALL') {
          pool = pool.filter((q) => q.topicId === topicId);
        } else if (typeof subjectId === 'string' && subjectId !== 'ALL') {
          pool = pool.filter((q) => q.subjectId === subjectId);
        }

        if (pool.length === 0) {
          res.status(400).json({ error: 'No questions match the selected test scope.' });
          return;
        }

        const cappedCount = Math.max(1, Math.min(Number(questionCount) || 20, pool.length));
        const chosen = shuffleArray(pool).slice(0, cappedCount);

        const sessionId = crypto.randomUUID();
        const safeMinutes = Math.max(5, Math.min(180, Number(timeLimitMinutes) || 30));
        const expiresAt = now + safeMinutes * 60_000 + 300_000;

        const storedKeys: StoredExamQuestionKey[] = [];
        const sanitizedQuestions = chosen.map((q) => {
          const key = RMC_QUESTION_KEYS[q.id];
          let finalOptions = [...q.options];
          let finalCorrectIndices = [...key.correctIndices];

          if (randomizeOptions && finalOptions.length > 1) {
            const shuffled = shuffleWithMultiIndexMap(finalOptions, finalCorrectIndices);
            finalOptions = shuffled.options;
            finalCorrectIndices = shuffled.correctIndices;
          }

          storedKeys.push({
            id: q.id,
            topicId: q.topicId,
            subtopic: q.subtopic,
            questionText: q.questionText,
            options: finalOptions,
            selectCount: q.selectCount,
            correctIndices: finalCorrectIndices.sort((a, b) => a - b),
            explanation: key.explanation,
            variantNote: key.variantNote,
            referenceUrl: key.referenceUrl,
            difficulty: q.difficulty,
            needsReview: q.needsReview,
            sourceNote: q.sourceNote,
          });

          return {
            id: q.id,
            topicId: q.topicId,
            moduleId: q.moduleId,
            subjectId: q.subjectId,
            subtopic: q.subtopic,
            questionText: q.questionText,
            options: finalOptions,
            selectCount: q.selectCount,
            difficulty: q.difficulty,
            needsReview: q.needsReview,
            sourceNote: q.sourceNote,
          };
        });

        const safeTitle =
          typeof title === 'string' && title.trim()
            ? title.trim().slice(0, 200)
            : 'RMC Timed Mock Test';

        const sessionData: ActiveExamSession = {
          sessionId,
          userId: uid,
          kind: kind === 'TOPIC_ASSESSMENT' ? 'TOPIC_ASSESSMENT' : 'MOCK_EXAM',
          title: safeTitle,
          startedAt: now,
          expiresAt,
          questions: storedKeys,
        };

        activeSessions.set(`${uid}:${sessionId}`, sessionData);
        const opaqueSessionToken = sealExamSessionVault(
          sessionData as unknown as Record<string, unknown>,
        );

        res.json({
          sessionId,
          opaqueSessionToken,
          startedAt: now,
          expiresAt,
          questions: sanitizedQuestions,
        });
      } catch {
        res.status(400).json({ error: 'Unable to start exam session.' });
      }
    },
  );

  // Server-side grading for Mock Exam / Subject / Topic Test
  app.post(
    '/api/exams/submit',
    requireVerifiedUser,
    rateLimit(15, 60_000),
    (req: AuthenticatedRequest, res) => {
      try {
        const uid = req.user!.uid;
        const now = Date.now();
        pruneExamCaches(now);

        const { sessionId, opaqueSessionToken, answers = {}, durationSeconds = 0 } = req.body ?? {};

        if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 128) {
          res.status(400).json({ error: 'Valid sessionId is required.' });
          return;
        }
        if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) {
          res.status(400).json({ error: 'Invalid answers payload.' });
          return;
        }
        if (Object.keys(answers).length > 200) {
          res.status(400).json({ error: 'Too many answer entries in submission.' });
          return;
        }

        const cacheKey = `${uid}:${sessionId}`;
        if (submittedSessionExpiries.has(cacheKey)) {
          res.status(409).json({ error: 'This exam session has already been submitted.' });
          return;
        }

        let session = activeSessions.get(cacheKey);
        if (!session && typeof opaqueSessionToken === 'string' && opaqueSessionToken.length < 32768) {
          session = unsealExamSessionVault<ActiveExamSession>(opaqueSessionToken);
        }

        if (!session || session.userId !== uid || session.sessionId !== sessionId) {
          res.status(404).json({ error: 'Exam session not found or unauthorized.' });
          return;
        }
        if (now > session.expiresAt) {
          activeSessions.delete(cacheKey);
          res.status(410).json({ error: 'Exam session has expired.' });
          return;
        }

        let correctCount = 0;
        const topicMap = new Map<string, { topicId: string; total: number; correct: number }>();

        const safeAnswers = answers as Record<string, unknown>;
        const detailedResults = session.questions.map((q) => {
          const rawChoice = Object.prototype.hasOwnProperty.call(safeAnswers, q.id)
            ? safeAnswers[q.id]
            : undefined;
          const selectedIndices = Array.isArray(rawChoice)
            ? normalizeIndices(rawChoice, q.options.length)
            : typeof rawChoice === 'number'
              ? normalizeIndices([rawChoice], q.options.length)
              : [];

          const isCorrect = sameSelection(selectedIndices, q.correctIndices);
          if (isCorrect) correctCount += 1;

          const entry = topicMap.get(q.topicId) ?? { topicId: q.topicId, total: 0, correct: 0 };
          entry.total += 1;
          if (isCorrect) entry.correct += 1;
          topicMap.set(q.topicId, entry);

          return {
            questionId: q.id,
            topicId: q.topicId,
            subtopic: q.subtopic,
            questionText: q.questionText,
            options: q.options,
            selectCount: q.selectCount,
            selectedIndices,
            correctIndices: q.correctIndices,
            isCorrect,
            explanation: q.explanation,
            variantNote: q.variantNote ?? '',
            referenceUrl: q.referenceUrl ?? '',
          };
        });

        const totalQuestions = session.questions.length;
        const accuracyPercent =
          totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

        const topicBreakdown = Array.from(topicMap.values()).map((item) => ({
          topicId: item.topicId,
          total: item.total,
          correct: item.correct,
          accuracyPercent: item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0,
        }));

        const recommendedTopicIds = topicBreakdown
          .filter((item) => item.accuracyPercent < 70)
          .map((item) => item.topicId);

        activeSessions.delete(cacheKey);
        submittedSessionExpiries.set(cacheKey, session.expiresAt);

        res.json({
          kind: session.kind,
          title: session.title,
          totalQuestions,
          correctCount,
          accuracyPercent,
          durationSeconds: Math.max(0, Math.min(86400, Number(durationSeconds) || 0)),
          topicBreakdown,
          recommendedTopicIds,
          detailedResults,
        });
      } catch {
        res.status(400).json({ error: 'Unable to score exam submission.' });
      }
    },
  );

  // Study Assistant strictly grounded in server-side Oracle RMC curriculum with daily & burst quotas
  app.post(
    '/api/ai/tutor',
    requireVerifiedUser,
    rateLimit(6, 60_000),
    aiAbuseGuard,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { message, history = [], topicId, weakTopicIds } = req.body ?? {};
        if (typeof message !== 'string' || message.trim().length < 2 || message.trim().length > 800) {
          res.status(400).json({ error: 'Please enter a clear question (2 to 800 characters).' });
          return;
        }
        const reply = await runAiTutor({
          message: message.trim(),
          history: Array.isArray(history) ? history : [],
          topicId: typeof topicId === 'string' && topicId.length <= 64 ? topicId : 'ALL',
          weakTopicIds: Array.isArray(weakTopicIds)
            ? weakTopicIds.filter((id): id is string => typeof id === 'string' && id.length <= 64)
            : [],
        });
        res.json({ reply });
      } catch (err) {
        const msg =
          err instanceof Error && err.message.includes('temporarily unavailable')
            ? err.message
            : 'AI Tutor could not respond right now. Please try again.';
        res.status(502).json({ error: msg });
      }
    },
  );

  // Catch unmatched /api/* routes cleanly with JSON 404
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Safe JSON error handler (prevents stack trace leaks on malformed JSON or server errors)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    next(err);
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RMC Exam Accelerator listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
