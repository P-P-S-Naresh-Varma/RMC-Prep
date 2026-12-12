import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Flag,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { saveQuestionAttempt, setBookmarkState } from '../lib/firestoreData';
import type {
  BookmarkRecord,
  Difficulty,
  QuestionAttemptRecord,
  QuestionItem,
  Topic,
} from '../lib/types';

export type PracticeMode =
  | 'TOPIC'
  | 'RANDOM'
  | 'INCORRECT'
  | 'BOOKMARKED'
  | 'DIFFICULTY'
  | 'EXPLAINED';

interface PracticeEngineViewProps {
  userId: string;
  topics: Topic[];
  questions: QuestionItem[];
  bookmarks: BookmarkRecord[];
  questionAttempts: QuestionAttemptRecord[];
  initialMode?: PracticeMode;
  initialTopicId?: string;
  onAttemptSaved: (record: QuestionAttemptRecord) => void;
  onBookmarkChanged: (itemId: string, record: BookmarkRecord | null) => void;
}

interface VerifiedAnswerFeedback {
  isCorrect: boolean;
  correctIndices: number[];
  explanation: string;
  variantNote?: string;
  referenceUrl?: string;
}

const RESUME_STORAGE_KEY = 'rmc_practice_resume_v2';

export const PracticeEngineView: React.FC<PracticeEngineViewProps> = ({
  userId,
  topics,
  questions,
  bookmarks,
  questionAttempts,
  initialMode = 'TOPIC',
  initialTopicId,
  onAttemptSaved,
  onBookmarkChanged,
}) => {
  const { getIdToken } = useAuth();
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [selectedTopicId, setSelectedTopicId] = useState<string>(initialTopicId || 'ALL');
  const [difficulty, setDifficulty] = useState<Difficulty>('MODERATE');
  const [activeDeck, setActiveDeck] = useState<QuestionItem[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<VerifiedAnswerFeedback | null>(null);
  const [sessionStats, setSessionStats] = useState({ answered: 0, correct: 0 });
  const [error, setError] = useState<string | null>(null);
  const [savedSessionAvailable, setSavedSessionAvailable] = useState(false);

  const bookmarkMap = useMemo(() => {
    const map = new Map<string, BookmarkRecord['state']>();
    bookmarks
      .filter((b) => b.itemType === 'QUESTION')
      .forEach((b) => map.set(b.itemId, b.state));
    return map;
  }, [bookmarks]);

  const incorrectIds = useMemo(() => {
    const latest = new Map<string, boolean>();
    [...questionAttempts]
      .sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0))
      .forEach((a) => latest.set(a.questionId, a.isCorrect));
    return new Set(
      Array.from(latest.entries())
        .filter(([, ok]) => !ok)
        .map(([id]) => id),
    );
  }, [questionAttempts]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`${RESUME_STORAGE_KEY}_${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { questionIds?: string[] };
        if (parsed.questionIds && parsed.questionIds.length > 0) {
          setSavedSessionAvailable(true);
        }
      }
    } catch {
      // ignore
    }
  }, [userId]);

  const buildDeck = (m: PracticeMode): QuestionItem[] => {
    let pool = [...questions];
    if (m === 'TOPIC' && selectedTopicId !== 'ALL') {
      pool = pool.filter((q) => q.topicId === selectedTopicId);
    } else if (m === 'INCORRECT') {
      pool = pool.filter((q) => incorrectIds.has(q.id));
    } else if (m === 'BOOKMARKED') {
      pool = pool.filter(
        (q) => bookmarkMap.get(q.id) === 'BOOKMARKED' || bookmarkMap.get(q.id) === 'FLAGGED',
      );
    } else if (m === 'DIFFICULTY') {
      pool = pool.filter((q) => q.difficulty === difficulty);
    } else if (m === 'EXPLAINED') {
      pool = pool.filter((q) => q.hasOfficialExplanation);
    } else if (m === 'RANDOM') {
      for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }
    return pool.slice(0, 30);
  };

  const persistResume = (
    deck: QuestionItem[],
    idx: number,
    stats: { answered: number; correct: number },
  ) => {
    try {
      localStorage.setItem(
        `${RESUME_STORAGE_KEY}_${userId}`,
        JSON.stringify({
          questionIds: deck.map((q) => q.id),
          currentIndex: idx,
          stats,
        }),
      );
    } catch {
      // ignore
    }
  };

  const handleStart = (chosenMode: PracticeMode = mode) => {
    setError(null);
    const deck = buildDeck(chosenMode);
    if (deck.length === 0) {
      setError('No questions match this filter.');
      return;
    }
    setActiveDeck(deck);
    setCurrentIndex(0);
    setSelectedOptions([]);
    setFeedback(null);
    setSessionStats({ answered: 0, correct: 0 });
    persistResume(deck, 0, { answered: 0, correct: 0 });
  };

  const handleResume = () => {
    try {
      const raw = localStorage.getItem(`${RESUME_STORAGE_KEY}_${userId}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        questionIds: string[];
        currentIndex: number;
        stats?: { answered: number; correct: number };
      };
      const byId = new Map(questions.map((q) => [q.id, q]));
      const restored = parsed.questionIds
        .map((id) => byId.get(id))
        .filter((q): q is QuestionItem => Boolean(q));
      if (restored.length === 0) return;
      setActiveDeck(restored);
      setCurrentIndex(Math.min(parsed.currentIndex, restored.length - 1));
      setSelectedOptions([]);
      setFeedback(null);
      setSessionStats(parsed.stats ?? { answered: 0, correct: 0 });
    } catch {
      // ignore
    }
  };

  const handleExit = () => {
    setActiveDeck(null);
    setSelectedOptions([]);
    setFeedback(null);
  };

  const currentQuestion = activeDeck ? activeDeck[currentIndex] : null;
  const currentState = currentQuestion ? bookmarkMap.get(currentQuestion.id) : undefined;

  const toggleOption = (idx: number) => {
    if (!currentQuestion || feedback) return;
    if (currentQuestion.selectCount <= 1) {
      setSelectedOptions([idx]);
      return;
    }
    setSelectedOptions((prev) => {
      if (prev.includes(idx)) return prev.filter((x) => x !== idx);
      const next =
        prev.length >= currentQuestion.selectCount ? [...prev.slice(1), idx] : [...prev, idx];
      return next.sort((a, b) => a - b);
    });
  };

  const handleSubmitAnswer = async () => {
    if (!currentQuestion || selectedOptions.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/practice/check', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          questionId: currentQuestion.id,
          selectedIndices: selectedOptions,
        }),
      });
      const data = (await res.json()) as VerifiedAnswerFeedback & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to verify answer.');

      setFeedback(data);
      const nextStats = {
        answered: sessionStats.answered + 1,
        correct: sessionStats.correct + (data.isCorrect ? 1 : 0),
      };
      setSessionStats(nextStats);
      if (activeDeck) {
        persistResume(activeDeck, currentIndex, nextStats);
      }

      const attempt = await saveQuestionAttempt({
        userId,
        questionId: currentQuestion.id,
        topicId: currentQuestion.topicId,
        selectedIndex: selectedOptions[0] ?? 0,
        isCorrect: data.isCorrect,
        mode,
      });
      onAttemptSaved(attempt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextQuestion = () => {
    if (!activeDeck) return;
    if (currentIndex + 1 >= activeDeck.length) {
      try {
        localStorage.removeItem(`${RESUME_STORAGE_KEY}_${userId}`);
        setSavedSessionAvailable(false);
      } catch {
        // ignore
      }
      setCurrentIndex(activeDeck.length);
      return;
    }
    const nextIdx = currentIndex + 1;
    setCurrentIndex(nextIdx);
    setSelectedOptions([]);
    setFeedback(null);
    persistResume(activeDeck, nextIdx, sessionStats);
  };

  const handleToggleState = async (targetState: 'BOOKMARKED' | 'FLAGGED') => {
    if (!currentQuestion) return;
    const next = currentState === targetState ? null : targetState;
    const rec = await setBookmarkState({
      userId,
      itemType: 'QUESTION',
      itemId: currentQuestion.id,
      topicId: currentQuestion.topicId,
      state: next,
    });
    onBookmarkChanged(currentQuestion.id, rec);
  };

  if (!activeDeck) {
    return (
      <div className="space-y-4 max-w-3xl mx-auto">
        {savedSessionAvailable && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleResume}
              className="min-h-[40px] px-3.5 rounded-xl border border-blue-600 text-blue-700 bg-blue-50 text-xs font-semibold hover:bg-blue-100 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Resume Last Drill
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-navy-900">Quick Drill</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {[
              { id: 'TOPIC', label: 'By Topic' },
              { id: 'RANDOM', label: 'Random Mix' },
              { id: 'INCORRECT', label: `Missed (${incorrectIds.size})` },
              { id: 'BOOKMARKED', label: 'Bookmarked' },
              { id: 'DIFFICULTY', label: 'By Difficulty' },
              { id: 'EXPLAINED', label: 'Oracle Docs (Q1–12)' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id as PracticeMode)}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold text-left transition-colors ${
                  mode === item.id
                    ? 'border-blue-600 bg-blue-50 text-navy-900'
                    : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {mode === 'TOPIC' && (
            <div>
              <label htmlFor="practice-topic" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Choose Topic
              </label>
              <select
                id="practice-topic"
                value={selectedTopicId}
                onChange={(e) => setSelectedTopicId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
              >
                <option value="ALL">All Topics ({questions.length} Qs)</option>
                {topics
                  .filter((t) => questions.some((q) => q.topicId === t.id))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {mode === 'DIFFICULTY' && (
            <div>
              <label htmlFor="practice-diff" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Choose Difficulty
              </label>
              <select
                id="practice-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
              >
                <option value="EASY">Easy</option>
                <option value="MODERATE">Moderate</option>
                <option value="CHALLENGING">Challenging</option>
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => handleStart(mode)}
            className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 inline-flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4" />
            Start Drill
          </button>
        </div>
      </div>
    );
  }

  if (currentIndex >= activeDeck.length || !currentQuestion) {
    const pct =
      sessionStats.answered > 0
        ? Math.round((sessionStats.correct / sessionStats.answered) * 100)
        : 0;
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-5">
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
        <div>
          <h2 className="font-display text-2xl font-bold text-navy-900">Drill Complete</h2>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {sessionStats.correct} / {sessionStats.answered} correct ({pct}%).
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => handleStart(mode)}
            className="min-h-[46px] px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
          >
            Drill Another Set
          </button>
          <button
            type="button"
            onClick={handleExit}
            className="min-h-[46px] px-5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Change Mode
          </button>
        </div>
      </div>
    );
  }

  const expectedLetters = feedback
    ? feedback.correctIndices.map((i) => String.fromCharCode(65 + i)).join(', ')
    : '';

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleExit}
          className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Exit & Save Place
        </button>

        <div className="text-xs font-mono tabular-nums text-slate-600">
          Q {currentIndex + 1} / {activeDeck.length} · {sessionStats.correct}/
          {sessionStats.answered}
        </div>
      </div>

      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-600 transition-all duration-200"
          style={{ width: `${((currentIndex + 1) / activeDeck.length) * 100}%` }}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="text-xs text-slate-500">
            <span className="font-semibold text-navy-900">{currentQuestion.id.toUpperCase()}</span>
            {' · '}
            {topics.find((t) => t.id === currentQuestion.topicId)?.title || 'RMC'}
            {currentQuestion.selectCount > 1 ? ` · Select ${currentQuestion.selectCount}` : ''}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleToggleState('BOOKMARKED')}
              aria-label="Bookmark question"
              className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center ${
                currentState === 'BOOKMARKED'
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-400 hover:text-slate-700'
              }`}
            >
              <Bookmark className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleToggleState('FLAGGED')}
              aria-label="Flag question"
              className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center ${
                currentState === 'FLAGGED'
                  ? 'border-amber-500 bg-amber-50 text-amber-700'
                  : 'border-slate-200 text-slate-400 hover:text-slate-700'
              }`}
            >
              <Flag className="w-4 h-4" />
            </button>
          </div>
        </div>

        <h2 className="text-base sm:text-lg font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
          {currentQuestion.questionText}
        </h2>

        <div className="space-y-2">
          {currentQuestion.options.map((opt, idx) => {
            const isSelected = selectedOptions.includes(idx);
            const isRight = feedback?.correctIndices.includes(idx);
            let style =
              'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50';
            if (feedback) {
              if (isRight) {
                style = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-medium';
              } else if (isSelected && !feedback.isCorrect) {
                style = 'border-red-500 bg-red-50 text-red-950';
              } else {
                style = 'border-slate-200 bg-slate-50/50 text-slate-500';
              }
            } else if (isSelected) {
              style = 'border-blue-600 bg-blue-50 text-navy-900 font-medium';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={Boolean(feedback)}
                onClick={() => toggleOption(idx)}
                className={`w-full text-left min-h-[48px] px-4 py-3 rounded-xl border text-sm transition-colors flex items-start gap-3 ${style}`}
              >
                <span className="font-mono text-xs mt-0.5 shrink-0 font-semibold">
                  {String.fromCharCode(65 + idx)}.
                </span>
                <span className="flex-1 leading-relaxed">{opt}</span>
                {feedback && isRight && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                )}
                {feedback && isSelected && !feedback.isCorrect && !isRight && (
                  <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {error}
          </div>
        )}

        {!feedback ? (
          <button
            type="button"
            disabled={selectedOptions.length !== currentQuestion.selectCount || submitting}
            onClick={handleSubmitAnswer}
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting
              ? 'Checking...'
              : currentQuestion.selectCount > 1
                ? `Submit (${selectedOptions.length}/${currentQuestion.selectCount})`
                : 'Submit Answer'}
          </button>
        ) : (
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div
              className={`rounded-xl p-4 border text-xs sm:text-sm space-y-1.5 ${
                feedback.isCorrect
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-red-200 bg-red-50 text-red-950'
              }`}
            >
              <div className="font-semibold flex items-center gap-2">
                {feedback.isCorrect ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" /> Correct
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-red-700" /> Incorrect — Correct:{' '}
                    {expectedLetters}
                  </>
                )}
              </div>
              <p className="leading-relaxed">{feedback.explanation}</p>
              {feedback.variantNote && (
                <p className="text-xs opacity-90 pt-1 border-t border-current/15">
                  <strong>Variant note:</strong> {feedback.variantNote}
                </p>
              )}
              {feedback.referenceUrl && feedback.referenceUrl.startsWith('https://') && (
                <a
                  href={feedback.referenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs underline font-medium"
                >
                  Oracle Docs <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={handleNextQuestion}
              className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 inline-flex items-center justify-center gap-2"
            >
              {currentIndex + 1 >= activeDeck.length ? 'Finish Drill' : 'Next'}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
