import type {
  ExamResultPayload,
  SanitizedExamQuestion,
  VerifiedAnswerFeedback,
} from './staticStudyEngine';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
const USE_STATIC_MODE = import.meta.env.VITE_STATIC_MODE === 'true' && !API_BASE;

export const isStaticStudyMode = USE_STATIC_MODE;

function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

export async function checkPracticeAnswer(params: {
  questionId: string;
  selectedIndices: number[];
  token: string | null;
}): Promise<VerifiedAnswerFeedback> {
  if (USE_STATIC_MODE) {
    const { staticCheckPractice } = await import('./staticStudyEngine');
    return staticCheckPractice(params.questionId, params.selectedIndices);
  }

  const res = await fetch(apiUrl('/api/practice/check'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.token ? { Authorization: `Bearer ${params.token}` } : {}),
    },
    body: JSON.stringify({
      questionId: params.questionId,
      selectedIndices: params.selectedIndices,
    }),
  });
  const data = (await res.json()) as VerifiedAnswerFeedback & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not verify answer right now.');
  return data;
}

export async function startExamSession(params: {
  kind: 'MOCK_EXAM' | 'TOPIC_ASSESSMENT';
  title: string;
  timeLimitMinutes: number;
  questionCount: number;
  topicId?: string;
  subjectId?: string;
  randomizeOptions?: boolean;
  token: string | null;
}): Promise<{
  sessionId: string;
  opaqueSessionToken: string;
  startedAt: number;
  expiresAt: number;
  questions: SanitizedExamQuestion[];
}> {
  if (USE_STATIC_MODE) {
    const { staticStartExam } = await import('./staticStudyEngine');
    return staticStartExam(params);
  }

  const res = await fetch(apiUrl('/api/exams/start'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.token ? { Authorization: `Bearer ${params.token}` } : {}),
    },
    body: JSON.stringify({
      kind: params.kind,
      title: params.title,
      timeLimitMinutes: params.timeLimitMinutes,
      questionCount: params.questionCount,
      topicId: params.topicId,
      subjectId: params.subjectId,
      randomizeOptions: params.randomizeOptions ?? false,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not start exam session.');
  return data;
}

export async function submitExamSession(params: {
  sessionId: string;
  opaqueSessionToken: string | null;
  answers: Record<string, number[]>;
  durationSeconds: number;
  token: string | null;
}): Promise<ExamResultPayload> {
  if (USE_STATIC_MODE) {
    const { staticSubmitExam } = await import('./staticStudyEngine');
    return staticSubmitExam({
      sessionId: params.sessionId,
      answers: params.answers,
      durationSeconds: params.durationSeconds,
    });
  }

  const res = await fetch(apiUrl('/api/exams/submit'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.token ? { Authorization: `Bearer ${params.token}` } : {}),
    },
    body: JSON.stringify({
      sessionId: params.sessionId,
      opaqueSessionToken: params.opaqueSessionToken,
      answers: params.answers,
      durationSeconds: params.durationSeconds,
    }),
  });
  const data = (await res.json()) as ExamResultPayload & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Failed to score exam.');
  return data;
}

export async function askStudyCoach(params: {
  message: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  topicId: string;
  weakTopicIds: string[];
  token: string | null;
}): Promise<string> {
  if (USE_STATIC_MODE) {
    const { staticLookupStudyNotes } = await import('./staticStudyEngine');
    return staticLookupStudyNotes({
      message: params.message,
      topicId: params.topicId,
    });
  }

  const res = await fetch(apiUrl('/api/ai/tutor'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.token ? { Authorization: `Bearer ${params.token}` } : {}),
    },
    body: JSON.stringify({
      message: params.message,
      history: params.history,
      topicId: params.topicId,
      weakTopicIds: params.weakTopicIds,
    }),
  });
  const data = (await res.json()) as { reply?: string; error?: string };
  if (!res.ok) throw new Error(data.error || 'AI Tutor could not respond.');
  return data.reply || '';
}
