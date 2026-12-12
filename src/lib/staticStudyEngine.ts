import {
  RMC_FLASHCARDS,
  RMC_LESSONS,
  RMC_QUESTIONS,
  RMC_TOPICS,
} from '../data/rmcCurriculum';
import { RMC_QUESTION_KEYS } from '../../server/rmcQuestionBank';
import type { ExamTopicBreakdown, QuestionItem } from './types';

export interface VerifiedAnswerFeedback {
  isCorrect: boolean;
  correctIndices: number[];
  explanation: string;
  variantNote?: string;
  referenceUrl?: string;
}

export interface SanitizedExamQuestion {
  id: string;
  topicId: string;
  moduleId: string;
  subjectId: string;
  subtopic: string;
  questionText: string;
  options: string[];
  selectCount: number;
  difficulty: string;
  needsReview?: boolean;
  sourceNote?: string;
}

export interface DetailedExamResult {
  questionId: string;
  topicId: string;
  subtopic: string;
  questionText: string;
  options: string[];
  selectCount: number;
  selectedIndices: number[];
  correctIndices: number[];
  isCorrect: boolean;
  explanation: string;
  variantNote?: string;
  referenceUrl?: string;
}

export interface ExamResultPayload {
  kind: 'MOCK_EXAM' | 'TOPIC_ASSESSMENT';
  title: string;
  totalQuestions: number;
  correctCount: number;
  accuracyPercent: number;
  durationSeconds: number;
  topicBreakdown: ExamTopicBreakdown[];
  recommendedTopicIds: string[];
  detailedResults: DetailedExamResult[];
}

interface StaticExamSession {
  sessionId: string;
  kind: 'MOCK_EXAM' | 'TOPIC_ASSESSMENT';
  title: string;
  startedAt: number;
  expiresAt: number;
  questions: Array<
    QuestionItem & {
      correctIndices: number[];
      explanation: string;
      variantNote?: string;
      referenceUrl?: string;
    }
  >;
}

const staticSessions = new Map<string, StaticExamSession>();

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
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function staticCheckPractice(
  questionId: string,
  selectedIndices: number[],
): VerifiedAnswerFeedback {
  const question = RMC_QUESTIONS.find((q) => q.id === questionId);
  const key = RMC_QUESTION_KEYS[questionId];
  if (!question || !key) {
    throw new Error('Question not found.');
  }
  const normalizedSelected = normalizeIndices(selectedIndices, question.options.length);
  if (normalizedSelected.length === 0) {
    throw new Error('Select at least one option.');
  }
  const expectedSorted = [...key.correctIndices].sort((a, b) => a - b);
  return {
    isCorrect: sameSelection(normalizedSelected, expectedSorted),
    correctIndices: expectedSorted,
    explanation: key.explanation,
    variantNote: key.variantNote ?? '',
    referenceUrl: key.referenceUrl ?? '',
  };
}

export function staticStartExam(params: {
  kind?: 'MOCK_EXAM' | 'TOPIC_ASSESSMENT';
  title?: string;
  timeLimitMinutes?: number;
  questionCount?: number;
  topicId?: string;
  subjectId?: string;
}) {
  let pool = [...RMC_QUESTIONS];
  if (params.topicId && params.topicId !== 'ALL') {
    pool = pool.filter((q) => q.topicId === params.topicId);
  } else if (params.subjectId && params.subjectId !== 'ALL') {
    pool = pool.filter((q) => q.subjectId === params.subjectId);
  }
  if (pool.length === 0) {
    throw new Error('No questions match the selected test scope.');
  }

  const cappedCount = Math.max(1, Math.min(Number(params.questionCount) || 20, pool.length));
  const chosen = shuffleArray(pool).slice(0, cappedCount);
  const now = Date.now();
  const safeMinutes = Math.max(5, Math.min(180, Number(params.timeLimitMinutes) || 30));
  const expiresAt = now + safeMinutes * 60_000 + 300_000;
  const sessionId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `static_${now}_${Math.random().toString(36).slice(2, 8)}`;

  const stored = chosen.map((q) => {
    const key = RMC_QUESTION_KEYS[q.id];
    return {
      ...q,
      options: [...q.options],
      correctIndices: [...(key?.correctIndices ?? [0])].sort((a, b) => a - b),
      explanation: key?.explanation ?? '',
      variantNote: key?.variantNote ?? '',
      referenceUrl: key?.referenceUrl ?? '',
    };
  });

  staticSessions.set(sessionId, {
    sessionId,
    kind: params.kind === 'TOPIC_ASSESSMENT' ? 'TOPIC_ASSESSMENT' : 'MOCK_EXAM',
    title: params.title?.trim().slice(0, 200) || 'RMC Timed Mock Test',
    startedAt: now,
    expiresAt,
    questions: stored,
  });

  const sanitizedQuestions: SanitizedExamQuestion[] = stored.map((q) => ({
    id: q.id,
    topicId: q.topicId,
    moduleId: q.moduleId,
    subjectId: q.subjectId,
    subtopic: q.subtopic,
    questionText: q.questionText,
    options: q.options,
    selectCount: q.selectCount,
    difficulty: q.difficulty,
    needsReview: q.needsReview,
    sourceNote: q.sourceNote,
  }));

  return {
    sessionId,
    opaqueSessionToken: `static:${sessionId}`,
    startedAt: now,
    expiresAt,
    questions: sanitizedQuestions,
  };
}

export function staticSubmitExam(params: {
  sessionId: string;
  answers: Record<string, number[]>;
  durationSeconds: number;
}): ExamResultPayload {
  const session = staticSessions.get(params.sessionId);
  if (!session) {
    throw new Error('Exam session not found.');
  }

  let correctCount = 0;
  const topicMap = new Map<string, { topicId: string; total: number; correct: number }>();

  const detailedResults: DetailedExamResult[] = session.questions.map((q) => {
    const selectedIndices = normalizeIndices(params.answers[q.id], q.options.length);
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
      variantNote: q.variantNote,
      referenceUrl: q.referenceUrl,
    };
  });

  const totalQuestions = session.questions.length;
  const accuracyPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const topicBreakdown: ExamTopicBreakdown[] = Array.from(topicMap.values()).map((item) => ({
    topicId: item.topicId,
    total: item.total,
    correct: item.correct,
    accuracyPercent: item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0,
  }));

  const recommendedTopicIds = topicBreakdown
    .filter((item) => item.accuracyPercent < 70)
    .map((item) => item.topicId);

  staticSessions.delete(params.sessionId);

  return {
    kind: session.kind,
    title: session.title,
    totalQuestions,
    correctCount,
    accuracyPercent,
    durationSeconds: Math.max(0, Math.min(86400, Number(params.durationSeconds) || 0)),
    topicBreakdown,
    recommendedTopicIds,
    detailedResults,
  };
}

export function staticLookupStudyNotes(params: {
  message: string;
  topicId?: string;
}): string {
  const query = params.message.toLowerCase();
  const stopWords = new Set(['what', 'how', 'when', 'where', 'this', 'that', 'with', 'from', 'explain', 'compare', 'about', 'here', 'keys', 'traps', 'simple', 'simply']);
  const tokens = query
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));

  const candidateLessons =
    params.topicId && params.topicId !== 'ALL'
      ? RMC_LESSONS.filter((l) => l.topicId === params.topicId)
      : RMC_LESSONS;

  const scoredLessons = candidateLessons
    .map((lesson) => {
      const haystack = `${lesson.title} ${lesson.summary} ${lesson.details || ''} ${(lesson.workflowSteps || []).join(' ')} ${lesson.watchOut || ''}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (haystack.includes(tok)) score += 1;
      }
      return { lesson, score };
    })
    .sort((a, b) => b.score - a.score);

  const topLesson = scoredLessons[0]?.lesson ?? candidateLessons[0];
  const topic = RMC_TOPICS.find((t) => t.id === (topLesson?.topicId || params.topicId));
  const card = RMC_FLASHCARDS.find((c) => c.topicId === topLesson?.topicId);

  const lines: string[] = [];
  if (topic) {
    lines.push(`${topic.title}`);
    lines.push(topic.overview);
  }
  if (topLesson) {
    lines.push('');
    lines.push(`Key Concept — ${topLesson.title}:`);
    lines.push(topLesson.summary);
    if (topLesson.workflowSteps && topLesson.workflowSteps.length > 0) {
      lines.push('');
      lines.push('Workflow:');
      topLesson.workflowSteps.slice(0, 5).forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    }
    if (topLesson.watchOut) {
      lines.push('');
      lines.push(`Exam Watch-Out: ${topLesson.watchOut}`);
    }
  }
  if (card) {
    lines.push('');
    lines.push(`Quick Memory Card: ${card.front} -> ${card.back}`);
  }
  lines.push('');
  lines.push('(Static GitHub Pages mode: answered from built-in RMC study notes. Live Gemini chat activates automatically when connected to a backend server.)');

  return lines.join('\n');
}
