import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Play,
  RotateCw,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  recordLessonCompletion,
  saveQuestionAttempt,
  setBookmarkState,
} from '../lib/firestoreData';
import type {
  BookmarkRecord,
  Flashcard,
  LearningProgressRecord,
  Lesson,
  QuestionAttemptRecord,
  QuestionItem,
  Subject,
  Topic,
} from '../lib/types';

interface DoomScrollLearnViewProps {
  userId: string;
  subjects: Subject[];
  topics: Topic[];
  lessons: Lesson[];
  questions: QuestionItem[];
  flashcards: Flashcard[];
  learningProgress: LearningProgressRecord[];
  questionAttempts: QuestionAttemptRecord[];
  bookmarks: BookmarkRecord[];
  streakDays?: number;
  selectedTopicId: string;
  onSelectTopic: (topicId: string) => void;
  onProgressUpdated: (record: LearningProgressRecord) => void;
  onAttemptSaved: (record: QuestionAttemptRecord) => void;
  onBookmarkChanged: (itemId: string, record: BookmarkRecord | null) => void;
  onStartTopicTest: (topic: Topic) => void;
}

type FeedFilter = 'ALL' | 'CONCEPTS' | 'CHECKS' | 'FLASHCARDS';

type FeedCard =
  | { kind: 'INTRO'; id: string; topic: Topic; subjectTitle: string }
  | { kind: 'CONCEPT'; id: string; topic: Topic; lesson: Lesson }
  | {
      kind: 'LESSON_CHECK';
      id: string;
      topic: Topic;
      lesson: Lesson;
      question: string;
      options: string[];
      correctIndices: number[];
      explanation: string;
    }
  | { kind: 'QUESTION'; id: string; topic: Topic; question: QuestionItem }
  | { kind: 'FLASHCARD'; id: string; topic: Topic; card: Flashcard }
  | { kind: 'TIP'; id: string; topic: Topic; label: string; text: string }
  | { kind: 'TOPIC_END'; id: string; topic: Topic };

function formatLetters(indices: number[]): string {
  return indices.map((i) => String.fromCharCode(65 + i)).join(', ');
}

export const DoomScrollLearnView: React.FC<DoomScrollLearnViewProps> = ({
  userId,
  subjects,
  topics,
  lessons,
  questions,
  flashcards,
  learningProgress,
  questionAttempts,
  bookmarks,
  streakDays = 0,
  selectedTopicId,
  onSelectTopic,
  onProgressUpdated,
  onAttemptSaved,
  onBookmarkChanged,
  onStartTopicTest,
}) => {
  const { getIdToken } = useAuth();
  const [filter, setFilter] = useState<FeedFilter>('ALL');
  const [hideCompleted, setHideCompleted] = useState(false);
  const [expandedLessons, setExpandedLessons] = useState<Record<string, boolean>>({});
  const [flippedCards, setFlippedCards] = useState<Record<string, boolean>>({});
  const [kcSelections, setKcSelections] = useState<Record<string, number>>({});
  const [qSelections, setQSelections] = useState<Record<string, number[]>>({});
  const [qFeedback, setQFeedback] = useState<
    Record<
      string,
      {
        isCorrect: boolean;
        correctIndices: number[];
        explanation: string;
        variantNote?: string;
        referenceUrl?: string;
      }
    >
  >({});
  const [qErrors, setQErrors] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.title])), [subjects]);

  const completedLessonIds = useMemo(
    () => new Set(learningProgress.filter((p) => p.completed).map((p) => p.lessonId)),
    [learningProgress],
  );

  const bookmarkMap = useMemo(() => {
    const map = new Map<string, BookmarkRecord['state']>();
    bookmarks.forEach((b) => map.set(b.itemId, b.state));
    return map;
  }, [bookmarks]);

  const attemptedQuestionIds = useMemo(
    () => new Set(questionAttempts.map((a) => a.questionId)),
    [questionAttempts],
  );

  const feedCards = useMemo(() => {
    const targetTopics =
      selectedTopicId === 'ALL' ? topics : topics.filter((t) => t.id === selectedTopicId);

    const cards: FeedCard[] = [];

    targetTopics.forEach((topic) => {
      const topicLessons = lessons
        .filter((l) => l.topicId === topic.id)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      const topicQuestions = questions.filter((q) => q.topicId === topic.id);
      const topicCards = flashcards.filter((c) => c.topicId === topic.id);

      cards.push({
        kind: 'INTRO',
        id: `intro_${topic.id}`,
        topic,
        subjectTitle: subjectMap.get(topic.subjectId) || 'Oracle RMC',
      });

      let qIdx = 0;
      let fIdx = 0;

      topicLessons.forEach((lesson) => {
        cards.push({ kind: 'CONCEPT', id: `les_${lesson.id}`, topic, lesson });

        (lesson.knowledgeChecks ?? []).slice(0, 1).forEach((kc, idx) => {
          cards.push({
            kind: 'LESSON_CHECK',
            id: `kc_${lesson.id}_${idx}`,
            topic,
            lesson,
            question: kc.question,
            options: kc.options,
            correctIndices: kc.correctIndices,
            explanation: kc.explanation,
          });
        });

        if (lesson.watchOut) {
          cards.push({
            kind: 'TIP',
            id: `tip_${lesson.id}`,
            topic,
            label: 'Watch Out',
            text: lesson.watchOut,
          });
        }

        if (qIdx < topicQuestions.length) {
          const q = topicQuestions[qIdx++];
          cards.push({ kind: 'QUESTION', id: `q_${q.id}`, topic, question: q });
        }

        if (fIdx < topicCards.length) {
          const card = topicCards[fIdx++];
          cards.push({ kind: 'FLASHCARD', id: `fc_${card.id}`, topic, card });
        }
      });

      while (qIdx < topicQuestions.length) {
        const q = topicQuestions[qIdx++];
        cards.push({ kind: 'QUESTION', id: `q_${q.id}`, topic, question: q });
      }

      while (fIdx < topicCards.length) {
        const card = topicCards[fIdx++];
        cards.push({ kind: 'FLASHCARD', id: `fc_${card.id}`, topic, card });
      }

      if (topic.examWatchOut) {
        cards.push({
          kind: 'TIP',
          id: `warn_${topic.id}`,
          topic,
          label: 'Source Note',
          text: topic.examWatchOut,
        });
      }

      if (topicQuestions.length > 0) {
        cards.push({ kind: 'TOPIC_END', id: `end_${topic.id}`, topic });
      }
    });

    return cards
      .filter((c) => {
        if (filter === 'CONCEPTS') {
          return c.kind === 'INTRO' || c.kind === 'CONCEPT' || c.kind === 'TIP';
        }
        if (filter === 'CHECKS') return c.kind === 'LESSON_CHECK' || c.kind === 'QUESTION';
        if (filter === 'FLASHCARDS') return c.kind === 'FLASHCARD';
        return true;
      })
      .filter((c) => {
        if (!hideCompleted) return true;
        if (c.kind === 'CONCEPT') return !completedLessonIds.has(c.lesson.id);
        if (c.kind === 'QUESTION') return !attemptedQuestionIds.has(c.question.id);
        if (c.kind === 'FLASHCARD') return bookmarkMap.get(c.card.id) !== 'REMEMBERED';
        return true;
      });
  }, [
    topics,
    lessons,
    questions,
    flashcards,
    selectedTopicId,
    subjectMap,
    filter,
    hideCompleted,
    completedLessonIds,
    attemptedQuestionIds,
    bookmarkMap,
  ]);

  const stats = useMemo(() => {
    const totalLessons = lessons.length;
    const doneLessons = lessons.filter((l) => completedLessonIds.has(l.id)).length;
    const progressPct = totalLessons > 0 ? Math.round((doneLessons / totalLessons) * 100) : 0;
    const totalAttempts = questionAttempts.length;
    const accPct =
      totalAttempts > 0
        ? Math.round((questionAttempts.filter((a) => a.isCorrect).length / totalAttempts) * 100)
        : null;
    return { totalLessons, doneLessons, progressPct, accPct };
  }, [lessons, completedLessonIds, questionAttempts]);

  const handleToggleDone = async (lesson: Lesson) => {
    const nextCompleted = !completedLessonIds.has(lesson.id);
    setBusyId(lesson.id);
    try {
      await recordLessonCompletion({
        userId,
        topicId: lesson.topicId,
        lessonId: lesson.id,
        completed: nextCompleted,
      });
      onProgressUpdated({
        id: `${userId}_${lesson.id}`,
        userId,
        topicId: lesson.topicId,
        lessonId: lesson.id,
        completed: nextCompleted,
      });
    } finally {
      setBusyId(null);
    }
  };

  const submitQuestion = async (question: QuestionItem, selectedIndices: number[]) => {
    if (selectedIndices.length === 0) return;
    setBusyId(question.id);
    setQErrors((prev) => {
      const next = { ...prev };
      delete next[question.id];
      return next;
    });
    try {
      const token = await getIdToken();
      const res = await fetch('/api/practice/check', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          questionId: question.id,
          selectedIndices,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQErrors((prev) => ({
          ...prev,
          [question.id]: data?.error || 'Could not verify answer right now.',
        }));
        return;
      }
      setQFeedback((prev) => ({
        ...prev,
        [question.id]: {
          isCorrect: Boolean(data.isCorrect),
          correctIndices: Array.isArray(data.correctIndices) ? data.correctIndices : [0],
          explanation: data.explanation || '',
          variantNote: data.variantNote || '',
          referenceUrl: data.referenceUrl || '',
        },
      }));
      const saved = await saveQuestionAttempt({
        userId,
        questionId: question.id,
        topicId: question.topicId,
        selectedIndex: selectedIndices[0] ?? 0,
        isCorrect: Boolean(data.isCorrect),
        mode: 'SCROLL_FEED',
      });
      onAttemptSaved(saved);
    } catch {
      setQErrors((prev) => ({
        ...prev,
        [question.id]: 'Network error while checking answer.',
      }));
    } finally {
      setBusyId(null);
    }
  };

  const handleOptionTap = (question: QuestionItem, idx: number) => {
    if (qFeedback[question.id] || busyId === question.id) return;
    if (question.selectCount === 1) {
      setQSelections((prev) => ({ ...prev, [question.id]: [idx] }));
      void submitQuestion(question, [idx]);
      return;
    }

    setQSelections((prev) => {
      const current = prev[question.id] ?? [];
      if (current.includes(idx)) {
        return { ...prev, [question.id]: current.filter((x) => x !== idx) };
      }
      const next =
        current.length >= question.selectCount
          ? [...current.slice(1), idx]
          : [...current, idx];
      return { ...prev, [question.id]: next.sort((a, b) => a - b) };
    });
  };

  const handleBookmarkQuestion = async (question: QuestionItem) => {
    const existing = bookmarkMap.get(question.id);
    const next = existing === 'BOOKMARKED' ? null : 'BOOKMARKED';
    const rec = await setBookmarkState({
      userId,
      itemType: 'QUESTION',
      itemId: question.id,
      topicId: question.topicId,
      state: next,
    });
    onBookmarkChanged(question.id, rec ?? null);
  };

  const handleFlashcardState = async (
    card: Flashcard,
    state: 'REMEMBERED' | 'NEEDS_REVISION',
  ) => {
    const rec = await setBookmarkState({
      userId,
      itemType: 'FLASHCARD',
      itemId: card.id,
      topicId: card.topicId,
      state,
    });
    onBookmarkChanged(card.id, rec ?? null);
  };

  const jumpNextUnread = () => {
    const nextCard = feedCards.find((c) => {
      if (c.kind === 'CONCEPT') return !completedLessonIds.has(c.lesson.id);
      if (c.kind === 'QUESTION') return !attemptedQuestionIds.has(c.question.id);
      return false;
    });
    if (nextCard && cardRefs.current[nextCard.id]) {
      cardRefs.current[nextCard.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Compact Sticky Progress & Topic Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums flex-wrap">
            <span className="font-semibold text-navy-900 text-sm">
              {stats.progressPct}% done
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {stats.doneLessons}/{stats.totalLessons} concepts
            </span>
            {stats.accPct !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>{stats.accPct}% accuracy</span>
              </>
            )}
            {streakDays > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{streakDays}d streak</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={jumpNextUnread}
            className="min-h-[36px] px-3 rounded-lg bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 whitespace-nowrap shrink-0"
          >
            Next Unread
          </button>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-blue-600 rounded-full transition-all duration-300"
            style={{ width: `${stats.progressPct}%` }}
          />
        </div>

        {/* Horizontal Topic Scroller */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          <button
            type="button"
            onClick={() => onSelectTopic('ALL')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              selectedTopicId === 'ALL'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Topics
          </button>
          {topics.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTopic(t.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedTopicId === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.title}
            </button>
          ))}
        </div>

        {/* Stream Mode & Hide Done */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'CONCEPTS', label: 'Concepts' },
                { id: 'CHECKS', label: 'Checks' },
                { id: 'FLASHCARDS', label: 'Flashcards' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-navy-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setHideCompleted((v) => !v)}
            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              hideCompleted
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {hideCompleted ? 'Unfinished Only' : 'Show All'}
          </button>
        </div>
      </div>

      {/* Doom-Scroll Card Stream */}
      {feedCards.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-navy-900">All caught up in this filter.</p>
          <button
            type="button"
            onClick={() => {
              setFilter('ALL');
              setHideCompleted(false);
            }}
            className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold hover:bg-slate-200"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {feedCards.map((item) => {
            if (item.kind === 'INTRO') {
              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  className="bg-navy-900 text-white rounded-2xl p-5 space-y-2"
                >
                  <div className="text-xs text-slate-300">
                    {item.subjectTitle} · ~{item.topic.estimatedMinutes ?? 12} min
                  </div>
                  <h2 className="font-display text-lg font-bold leading-snug">
                    {item.topic.title}
                  </h2>
                  <p className="text-sm text-slate-200 leading-relaxed">{item.topic.overview}</p>
                  {item.topic.keyPoints.length > 0 && (
                    <ul className="text-xs text-slate-300 pt-1 space-y-1 list-disc pl-4">
                      {item.topic.keyPoints.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            }

            if (item.kind === 'CONCEPT') {
              const isDone = completedLessonIds.has(item.lesson.id);
              const isExpanded = Boolean(expandedLessons[item.lesson.id]);
              const hasMore = Boolean(
                item.lesson.details ||
                  (item.lesson.workflowSteps && item.lesson.workflowSteps.length > 0),
              );

              return (
                <article
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  className={`bg-white border rounded-2xl p-4 sm:p-5 space-y-3 transition-colors ${
                    isDone ? 'border-emerald-200 bg-emerald-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">
                        {item.topic.title}
                        {item.lesson.mappedRef ? ` · ${item.lesson.mappedRef}` : ''}
                      </div>
                      <h3 className="font-display text-base font-bold text-navy-900 mt-0.5">
                        {item.lesson.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === item.lesson.id}
                      onClick={() => handleToggleDone(item.lesson)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                        isDone
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isDone ? 'Done' : 'Mark Done'}
                    </button>
                  </div>

                  <p className="text-sm text-slate-800 leading-relaxed">{item.lesson.summary}</p>

                  {isExpanded && (
                    <div className="pt-2 border-t border-slate-100 space-y-2.5 text-sm text-slate-700">
                      {item.lesson.details && (
                        <p className="leading-relaxed">{item.lesson.details}</p>
                      )}
                      {item.lesson.workflowSteps && item.lesson.workflowSteps.length > 0 && (
                        <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                          {item.lesson.workflowSteps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {hasMore && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedLessons((prev) => ({
                          ...prev,
                          [item.lesson.id]: !prev[item.lesson.id],
                        }))
                      }
                      className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                    >
                      {isExpanded ? (
                        <>
                          Less <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          Read details <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  )}
                </article>
              );
            }

            if (item.kind === 'TIP') {
              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  className="bg-amber-50/70 border border-amber-200 rounded-2xl px-4 py-3.5 text-sm text-slate-800"
                >
                  <div className="text-xs font-semibold text-amber-800 mb-0.5 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {item.label} · {item.topic.title}
                  </div>
                  <p className="leading-relaxed text-xs sm:text-sm">{item.text}</p>
                </div>
              );
            }

            if (item.kind === 'LESSON_CHECK') {
              const chosen = kcSelections[item.id];
              const answered = chosen !== undefined;
              const isCorrect = answered && item.correctIndices.includes(chosen);

              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="text-xs font-semibold text-blue-700">
                    Quick Check · {item.topic.title}
                  </div>
                  <p className="text-sm font-medium text-slate-900 leading-relaxed">
                    {item.question}
                  </p>
                  <div className="space-y-2">
                    {item.options.map((opt, idx) => {
                      const picked = chosen === idx;
                      const right = answered && item.correctIndices.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={answered}
                          onClick={() => setKcSelections((prev) => ({ ...prev, [item.id]: idx }))}
                          className={`w-full min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-sm flex items-center gap-2.5 transition-colors ${
                            right
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-medium'
                              : picked
                                ? 'border-red-500 bg-red-50 text-red-900'
                                : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span className="font-mono text-xs font-semibold shrink-0">
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span className="flex-1">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {answered && (
                    <div
                      className={`rounded-xl p-3 text-xs leading-relaxed flex items-start gap-2 ${
                        isCorrect
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'bg-red-50 text-red-900'
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{item.explanation}</span>
                    </div>
                  )}
                </div>
              );
            }

            if (item.kind === 'QUESTION') {
              const fb = qFeedback[item.question.id];
              const chosenList = qSelections[item.question.id] ?? [];
              const bookmarked = bookmarkMap.get(item.question.id) === 'BOOKMARKED';
              const isMulti = item.question.selectCount > 1;

              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs text-slate-500">
                      {item.question.id.toUpperCase()} · {item.topic.title}
                      {isMulti ? ` · Select ${item.question.selectCount}` : ''}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBookmarkQuestion(item.question)}
                      aria-label="Bookmark question"
                      className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center ${
                        bookmarked ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                  </div>

                  {item.question.needsReview && item.question.sourceNote && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      {item.question.sourceNote}
                    </div>
                  )}

                  <p className="text-sm font-medium text-slate-900 leading-relaxed whitespace-pre-line">
                    {item.question.questionText}
                  </p>

                  <div className="space-y-2">
                    {item.question.options.map((opt, idx) => {
                      const picked = chosenList.includes(idx);
                      const isRight = fb && fb.correctIndices.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={Boolean(fb) || busyId === item.question.id}
                          onClick={() => handleOptionTap(item.question, idx)}
                          className={`w-full min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-sm flex items-start gap-2.5 transition-colors ${
                            isRight
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-medium'
                              : fb && picked
                                ? 'border-red-500 bg-red-50 text-red-900'
                                : picked
                                  ? 'border-blue-600 bg-blue-50 text-navy-900 font-medium'
                                  : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span className="font-mono text-xs font-semibold mt-0.5 shrink-0">
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span className="flex-1">{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  {isMulti && !fb && (
                    <button
                      type="button"
                      disabled={
                        chosenList.length !== item.question.selectCount ||
                        busyId === item.question.id
                      }
                      onClick={() => submitQuestion(item.question, chosenList)}
                      className="min-h-[42px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                    >
                      Check Answer ({chosenList.length}/{item.question.selectCount})
                    </button>
                  )}

                  {qErrors[item.question.id] && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {qErrors[item.question.id]}
                    </div>
                  )}

                  {fb && (
                    <div
                      className={`rounded-xl p-3 text-xs leading-relaxed space-y-1.5 ${
                        fb.isCorrect
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'bg-red-50 text-red-900'
                      }`}
                    >
                      <div className="font-semibold flex items-center gap-1.5">
                        {fb.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 shrink-0" />
                        )}
                        {fb.isCorrect
                          ? 'Correct'
                          : `Correct answer: ${formatLetters(fb.correctIndices)}`}
                      </div>
                      {fb.explanation && <p>{fb.explanation}</p>}
                      {fb.variantNote && (
                        <p className="text-[11px] opacity-90 pt-1 border-t border-current/15">
                          <strong>Dump variant note:</strong> {fb.variantNote}
                        </p>
                      )}
                      {fb.referenceUrl && fb.referenceUrl.startsWith('https://') && (
                        <a
                          href={fb.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] underline font-medium"
                        >
                          Oracle Docs <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            if (item.kind === 'FLASHCARD') {
              const flipped = Boolean(flippedCards[item.card.id]);
              const state = bookmarkMap.get(item.card.id);

              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Flashcard · {item.topic.title}</span>
                    {state === 'REMEMBERED' && (
                      <span className="text-emerald-700 font-medium">Known</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setFlippedCards((prev) => ({ ...prev, [item.card.id]: !flipped }))
                    }
                    className={`w-full min-h-[108px] rounded-xl p-4 text-left flex flex-col justify-between transition-colors ${
                      flipped
                        ? 'bg-navy-900 text-white'
                        : 'bg-slate-50 border border-slate-200 text-navy-900'
                    }`}
                  >
                    <p className="text-sm sm:text-base font-medium leading-relaxed">
                      {flipped ? item.card.back : item.card.front}
                    </p>
                    <span
                      className={`text-[11px] mt-3 inline-flex items-center gap-1 ${
                        flipped ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      <RotateCw className="w-3 h-3" />
                      {flipped ? 'Tap for front' : 'Tap to reveal answer'}
                    </span>
                  </button>

                  {flipped && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleFlashcardState(item.card, 'NEEDS_REVISION')}
                        className={`flex-1 min-h-[40px] rounded-xl border text-xs font-semibold ${
                          state === 'NEEDS_REVISION'
                            ? 'border-amber-500 bg-amber-50 text-amber-900'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Review Again
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFlashcardState(item.card, 'REMEMBERED')}
                        className={`flex-1 min-h-[40px] rounded-xl border text-xs font-semibold ${
                          state === 'REMEMBERED'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Got It
                      </button>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div
                key={item.id}
                ref={(el) => {
                  cardRefs.current[item.id] = el;
                }}
                className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs text-slate-500">End of {item.topic.title}</div>
                  <div className="text-sm font-semibold text-navy-900">
                    Ready to test this topic?
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartTopicTest(item.topic)}
                  className="min-h-[42px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  Topic Test
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
