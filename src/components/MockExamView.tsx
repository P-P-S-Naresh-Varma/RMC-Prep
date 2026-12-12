import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Grid,
  Play,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { saveExamAttempt } from '../lib/firestoreData';
import type {
  AssessmentConfig,
  ExamAttemptRecord,
  ExamTopicBreakdown,
  QuestionItem,
  Subject,
  Topic,
} from '../lib/types';

interface MockExamViewProps {
  userId: string;
  subjects: Subject[];
  topics: Topic[];
  questions: QuestionItem[];
  assessments: AssessmentConfig[];
  initialTopicAssessment?: Topic | null;
  onClearInitialAssessment: () => void;
  onExamCompleted: (attempt: ExamAttemptRecord) => void;
  onOpenTopic: (topicId: string) => void;
}

interface SanitizedExamQuestion {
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

interface DetailedExamResult {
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

interface ExamResultPayload {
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

export const MockExamView: React.FC<MockExamViewProps> = ({
  userId,
  subjects,
  topics,
  questions,
  assessments,
  initialTopicAssessment,
  onClearInitialAssessment,
  onExamCompleted,
  onOpenTopic,
}) => {
  const { getIdToken } = useAuth();

  const [questionCount, setQuestionCount] = useState(20);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(30);
  const [selectedScope, setSelectedScope] = useState('ALL');

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [opaqueToken, setOpaqueToken] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState('RMC Timed Mock');
  const [activeKind, setActiveKind] = useState<'MOCK_EXAM' | 'TOPIC_ASSESSMENT'>('MOCK_EXAM');
  const [examQuestions, setExamQuestions] = useState<SanitizedExamQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [totalSecondsAllocated, setTotalSecondsAllocated] = useState(0);
  const [showNavGrid, setShowNavGrid] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExamResultPayload | null>(null);

  const launchExamSession = async (params: {
    kind: 'MOCK_EXAM' | 'TOPIC_ASSESSMENT';
    title: string;
    timeLimit: number;
    questionCount: number;
    topicId?: string;
    subjectId?: string;
  }) => {
    setStarting(true);
    setError(null);
    setResult(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/exams/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          kind: params.kind,
          title: params.title,
          timeLimitMinutes: params.timeLimit,
          questionCount: params.questionCount,
          topicId: params.topicId,
          subjectId: params.subjectId,
          randomizeOptions: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start exam session.');

      setSessionId(data.sessionId);
      setOpaqueToken(data.opaqueSessionToken);
      setActiveTitle(params.title);
      setActiveKind(params.kind);
      setExamQuestions(data.questions);
      setAnswers({});
      setFlagged({});
      setCurrentIdx(0);
      const totalSec = params.timeLimit * 60;
      setSecondsLeft(totalSec);
      setTotalSecondsAllocated(totalSec);
      setShowSubmitConfirm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch exam.');
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    if (!initialTopicAssessment) return;
    const topicQCount = questions.filter((q) => q.topicId === initialTopicAssessment.id).length;
    onClearInitialAssessment();
    if (topicQCount > 0) {
      void launchExamSession({
        kind: 'TOPIC_ASSESSMENT',
        title: `Topic Test: ${initialTopicAssessment.title}`,
        timeLimit: Math.max(10, topicQCount * 2),
        questionCount: topicQCount,
        topicId: initialTopicAssessment.id,
      });
    } else {
      setError(`No practice questions mapped directly to ${initialTopicAssessment.title} yet.`);
    }
  }, [initialTopicAssessment]);

  useEffect(() => {
    if (!sessionId || result) return;
    if (secondsLeft <= 0) {
      void handleSubmitExam();
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionId, result, secondsLeft]);

  const handleStartCustomMock = () => {
    const isSubject = selectedScope.startsWith('SUBJ:');
    const isTopic = selectedScope.startsWith('TOP:');
    const subjectId = isSubject ? selectedScope.slice(5) : undefined;
    const topicId = isTopic ? selectedScope.slice(4) : undefined;
    const scopeLabel = subjectId
      ? subjects.find((s) => s.id === subjectId)?.title || 'Subject'
      : topicId
        ? topics.find((t) => t.id === topicId)?.title || 'Topic'
        : 'All RMC Domains';

    void launchExamSession({
      kind: topicId || subjectId ? 'TOPIC_ASSESSMENT' : 'MOCK_EXAM',
      title: `${scopeLabel} (${questionCount} Qs)`,
      timeLimit: timeLimitMinutes,
      questionCount,
      subjectId,
      topicId,
    });
  };

  const handleStartPreset = (cfg: AssessmentConfig) => {
    void launchExamSession({
      kind: cfg.kind,
      title: cfg.title,
      timeLimit: cfg.timeLimitMinutes,
      questionCount: cfg.questionCount,
      subjectId: cfg.subjectId,
      topicId: cfg.topicId,
    });
  };

  const handleToggleOption = (q: SanitizedExamQuestion, idx: number) => {
    setAnswers((prev) => {
      if (q.selectCount <= 1) {
        return { ...prev, [q.id]: [idx] };
      }
      const existing = prev[q.id] ?? [];
      if (existing.includes(idx)) {
        const next = existing.filter((x) => x !== idx);
        if (next.length === 0) {
          const copy = { ...prev };
          delete copy[q.id];
          return copy;
        }
        return { ...prev, [q.id]: next };
      }
      const next =
        existing.length >= q.selectCount ? [...existing.slice(1), idx] : [...existing, idx];
      return { ...prev, [q.id]: next.sort((a, b) => a - b) };
    });
  };

  const handleSubmitExam = async () => {
    if (!sessionId || submitting) return;
    setSubmitting(true);
    setShowSubmitConfirm(false);
    setError(null);
    try {
      const token = await getIdToken();
      const durationSeconds = Math.max(0, totalSecondsAllocated - secondsLeft);
      const res = await fetch('/api/exams/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          sessionId,
          opaqueSessionToken: opaqueToken,
          answers,
          durationSeconds,
        }),
      });
      const data = (await res.json()) as ExamResultPayload & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to score exam.');

      setResult(data);
      setSessionId(null);
      setOpaqueToken(null);

      const saved = await saveExamAttempt({
        userId,
        kind: data.kind,
        title: data.title,
        totalQuestions: data.totalQuestions,
        correctCount: data.correctCount,
        accuracyPercent: data.accuracyPercent,
        durationSeconds: data.durationSeconds,
        topicBreakdown: data.topicBreakdown,
        recommendedTopicIds: data.recommendedTopicIds,
      });
      onExamCompleted(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to score submission.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  if (result) {
    return (
      <div className="space-y-6 max-w-3xl mx-auto">
        <div className="bg-navy-900 text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-blue-200 mb-1">
              {result.kind === 'TOPIC_ASSESSMENT' ? 'Assessment Results' : 'Mock Exam Results'}
            </p>
            <h1 className="font-display text-xl font-bold">{result.title}</h1>
            <p className="text-xs text-slate-300 mt-1">
              Practice score only · 65% target benchmark for 1Z0-1058
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="font-mono text-3xl font-bold tabular-nums">
              {result.correctCount} / {result.totalQuestions}
            </div>
            <div className="text-sm text-blue-200 font-mono tabular-nums">
              {result.accuracyPercent}% · {Math.floor(result.durationSeconds / 60)}m{' '}
              {result.durationSeconds % 60}s
            </div>
          </div>
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-navy-900">Topic Breakdown</h2>
          <div className="divide-y divide-slate-100">
            {result.topicBreakdown.map((tb) => {
              const t = topics.find((item) => item.id === tb.topicId);
              const needsWork = tb.accuracyPercent < 70;
              return (
                <div
                  key={tb.topicId}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-navy-900">
                      {t?.title || tb.topicId}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {tb.correct}/{tb.total} ({tb.accuracyPercent}%)
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        needsWork ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {needsWork ? 'Revise' : 'Strong'}
                    </span>
                    {needsWork && t && (
                      <button
                        type="button"
                        onClick={() => onOpenTopic(t.id)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                      >
                        Scroll Topic
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-navy-900">Answer Review</h2>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="min-h-[42px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
            >
              New Mock Test
            </button>
          </div>

          {result.detailedResults.map((item, idx) => (
            <div
              key={item.questionId}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Q{idx + 1} · {item.questionId.toUpperCase()}
                </span>
                <span
                  className={`font-semibold inline-flex items-center gap-1 ${
                    item.isCorrect ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {item.isCorrect ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Correct
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" /> Incorrect
                    </>
                  )}
                </span>
              </div>

              <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                {item.questionText}
              </p>

              <div className="space-y-1.5 text-xs sm:text-sm">
                {item.options.map((opt, oIdx) => {
                  const isCorrect = item.correctIndices.includes(oIdx);
                  const isSelected = item.selectedIndices.includes(oIdx);
                  let cls = 'border-slate-200 bg-slate-50/50 text-slate-700';
                  if (isCorrect) cls = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-medium';
                  else if (isSelected) cls = 'border-red-400 bg-red-50 text-red-950';
                  return (
                    <div key={oIdx} className={`px-3 py-2 rounded-xl border ${cls}`}>
                      <span className="font-mono mr-2">{String.fromCharCode(65 + oIdx)}.</span>
                      {opt}
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
                <p>
                  <strong>Explanation: </strong>
                  {item.explanation}
                </p>
                {item.variantNote && (
                  <p className="text-amber-900">
                    <strong>Variant note: </strong>
                    {item.variantNote}
                  </p>
                )}
                {item.referenceUrl && item.referenceUrl.startsWith('https://') && (
                  <a
                    href={item.referenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 underline font-medium"
                  >
                    Oracle Docs <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (sessionId && examQuestions.length > 0) {
    const q = examQuestions[currentIdx];
    const selectedList = answers[q.id] ?? [];
    const unansweredCount = examQuestions.filter(
      (item) => !answers[item.id] || answers[item.id].length === 0,
    ).length;
    const isLowTime = secondsLeft < 300;

    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 truncate">{activeTitle}</div>
            <div className="text-sm font-semibold text-navy-900 font-mono tabular-nums">
              Q {currentIdx + 1} / {examQuestions.length} · {unansweredCount} left
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`min-h-[40px] px-3 rounded-xl border font-mono text-sm font-semibold tabular-nums inline-flex items-center gap-1.5 ${
                isLowTime
                  ? 'border-red-300 bg-red-50 text-red-800'
                  : 'border-slate-200 bg-slate-50 text-navy-900'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatTimer(secondsLeft)}
            </div>

            <button
              type="button"
              onClick={() => setShowNavGrid((v) => !v)}
              className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-navy-900 inline-flex items-center gap-1.5"
            >
              <Grid className="w-4 h-4" />
              Grid
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
            >
              Submit
            </button>
          </div>
        </div>

        {showNavGrid && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
              {examQuestions.map((item, idx) => {
                const isAns = Boolean(answers[item.id]?.length);
                const isFlag = flagged[item.id];
                const isCurr = idx === currentIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCurrentIdx(idx);
                      setShowNavGrid(false);
                    }}
                    className={`min-h-[40px] rounded-xl font-mono text-xs font-semibold border ${
                      isCurr ? 'border-navy-900 ring-2 ring-navy-900/20' : 'border-slate-200'
                    } ${
                      isFlag
                        ? 'bg-amber-100 text-amber-900 border-amber-400'
                        : isAns
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              {q.id.toUpperCase()} · {q.selectCount > 1 ? `Select ${q.selectCount}` : 'Single choice'}
            </span>
            <button
              type="button"
              onClick={() => setFlagged((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                flagged[q.id]
                  ? 'border-amber-500 bg-amber-50 text-amber-900'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              {flagged[q.id] ? 'Flagged' : 'Flag'}
            </button>
          </div>

          <h2 className="text-base sm:text-lg font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
            {q.questionText}
          </h2>

          <div className="space-y-2.5">
            {q.options.map((opt, idx) => {
              const selected = selectedList.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleToggleOption(q, idx)}
                  className={`w-full text-left min-h-[48px] px-4 py-3 rounded-xl border text-sm flex items-start gap-3 transition-colors ${
                    selected
                      ? 'border-blue-600 bg-blue-50 text-navy-900 font-medium'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-mono text-xs font-semibold mt-0.5 shrink-0">
                    {String.fromCharCode(65 + idx)}.
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 disabled:opacity-40"
            >
              Previous
            </button>
            {currentIdx < examQuestions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(examQuestions.length - 1, i + 1))}
                className="min-h-[44px] px-5 rounded-xl bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(true)}
                className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
              >
                Submit Exam
              </button>
            )}
          </div>
        </div>

        {showSubmitConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
              <div className="flex items-center gap-2.5 text-navy-900">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h3 className="font-display text-lg font-bold">Submit Exam?</h3>
              </div>
              <p className="text-sm text-slate-600">
                Answered{' '}
                <strong className="tabular-nums">
                  {examQuestions.length - unansweredCount} of {examQuestions.length}
                </strong>{' '}
                questions.
              </p>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitExam}
                  className="flex-1 min-h-[44px] rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting ? 'Scoring...' : 'Confirm & Score'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          {error}
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-navy-900">Custom Mock Test</h2>
          <span className="text-[11px] text-slate-500">{questions.length} questions</span>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="mock-count" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Questions
            </label>
            <select
              id="mock-count"
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value={10}>10 Questions</option>
              <option value={20}>20 Questions</option>
              <option value={30}>30 Questions</option>
              <option value={60}>60 Questions (1Z0-1058 Sim)</option>
            </select>
          </div>

          <div>
            <label htmlFor="mock-time" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Time Limit
            </label>
            <select
              id="mock-time"
              value={timeLimitMinutes}
              onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value={15}>15 Minutes</option>
              <option value={30}>30 Minutes</option>
              <option value={45}>45 Minutes</option>
              <option value={90}>90 Minutes</option>
            </select>
          </div>

          <div>
            <label htmlFor="mock-topic" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Scope
            </label>
            <select
              id="mock-topic"
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="ALL">All Domains ({questions.length} Qs)</option>
              {subjects.map((s) => (
                <option key={s.id} value={`SUBJ:${s.id}`}>
                  {s.title}
                </option>
              ))}
              {topics
                .filter((t) => questions.some((q) => q.topicId === t.id))
                .map((t) => (
                  <option key={t.id} value={`TOP:${t.id}`}>
                    Topic: {t.title}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={starting}
          onClick={handleStartCustomMock}
          className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Play className="w-4 h-4" />
          {starting ? 'Starting...' : 'Start Timed Mock'}
        </button>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-navy-900">Ready-Made Mock Tests</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {assessments.map((cfg) => (
            <div
              key={cfg.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs text-blue-700 font-semibold font-mono tabular-nums">
                  {cfg.questionCount} Qs · {cfg.timeLimitMinutes} min
                </div>
                <h3 className="font-display text-sm font-bold text-navy-900 mt-0.5">{cfg.title}</h3>
                <p className="text-xs text-slate-600 mt-1">{cfg.description}</p>
              </div>
              <button
                type="button"
                disabled={starting}
                onClick={() => handleStartPreset(cfg)}
                className="min-h-[40px] px-4 rounded-xl bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 self-start"
              >
                Start
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
