import React, { useMemo, useState } from 'react';
import { Download, LogOut, Play } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePWAInstall } from '../hooks/usePWA';
import { updateUserPreferences } from '../lib/firestoreData';
import type {
  ExamAttemptRecord,
  ExperienceLevel,
  LearningProgressRecord,
  Lesson,
  QuestionAttemptRecord,
  QuestionItem,
  Topic,
} from '../lib/types';

interface ProgressViewProps {
  topics: Topic[];
  lessons: Lesson[];
  questions: QuestionItem[];
  learningProgress: LearningProgressRecord[];
  questionAttempts: QuestionAttemptRecord[];
  examAttempts: ExamAttemptRecord[];
  onStudyTopic: (topicId: string) => void;
  onStartTopicTest: (topic: Topic) => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  topics,
  lessons,
  questions,
  learningProgress,
  questionAttempts,
  examAttempts,
  onStudyTopic,
  onStartTopicTest,
}) => {
  const { profile, firebaseUser, logout, refreshProfile } = useAuth();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    profile?.experienceLevel || 'BEGINNER',
  );
  const [dailyMinutes, setDailyMinutes] = useState<number>(profile?.dailyMinutes || 30);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const summary = useMemo(() => {
    const completedIds = new Set(
      learningProgress.filter((p) => p.completed).map((p) => p.lessonId),
    );
    const totalLessons = lessons.length;
    const doneLessons = lessons.filter((l) => completedIds.has(l.id)).length;
    const progressPct = totalLessons > 0 ? Math.round((doneLessons / totalLessons) * 100) : 0;

    const totalQs = questionAttempts.length;
    const accPct =
      totalQs > 0
        ? Math.round((questionAttempts.filter((a) => a.isCorrect).length / totalQs) * 100)
        : null;

    const avgMock =
      examAttempts.length > 0
        ? Math.round(
            examAttempts.reduce((acc, e) => acc + e.accuracyPercent, 0) / examAttempts.length,
          )
        : null;

    const topicRows = topics.map((t) => {
      const tLessons = lessons.filter((l) => l.topicId === t.id);
      const tDone = tLessons.filter((l) => completedIds.has(l.id)).length;
      const tQs = questionAttempts.filter((a) => a.topicId === t.id);
      const tAcc =
        tQs.length > 0
          ? Math.round((tQs.filter((a) => a.isCorrect).length / tQs.length) * 100)
          : null;
      const needsWork =
        (tAcc !== null && tAcc < 70) || (tLessons.length > 0 && tDone < tLessons.length);
      return {
        topic: t,
        totalLessons: tLessons.length,
        doneLessons: tDone,
        attempts: tQs.length,
        accuracy: tAcc,
        needsWork,
      };
    });

    topicRows.sort((a, b) => {
      const scoreA = a.accuracy ?? 50;
      const scoreB = b.accuracy ?? 50;
      return scoreA - scoreB;
    });

    return { progressPct, doneLessons, totalLessons, accPct, avgMock, topicRows };
  }, [topics, lessons, learningProgress, questionAttempts, examAttempts]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      await updateUserPreferences(profile.uid, {
        displayName: displayName.trim() || profile.displayName,
        experienceLevel,
        dailyMinutes,
      });
      await refreshProfile();
      setSavedMsg('Saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Top KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Course Progress</div>
          <div className="font-mono text-2xl font-bold text-navy-900 tabular-nums mt-1">
            {summary.progressPct}%
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Concepts Done</div>
          <div className="font-mono text-2xl font-bold text-navy-900 tabular-nums mt-1">
            {summary.doneLessons}/{summary.totalLessons}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Practice Accuracy</div>
          <div className="font-mono text-2xl font-bold text-navy-900 tabular-nums mt-1">
            {summary.accPct !== null ? `${summary.accPct}%` : '—'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Mock Average</div>
          <div className="font-mono text-2xl font-bold text-navy-900 tabular-nums mt-1">
            {summary.avgMock !== null ? `${summary.avgMock}%` : '—'}
          </div>
        </div>
      </section>

      {/* Topic Breakdown & Weak Areas */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 className="font-display text-base font-bold text-navy-900">
          Topic Progress & Weak Areas
        </h2>

        {summary.topicRows.length === 0 ? (
          <p className="text-sm text-slate-500">No topics available yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {summary.topicRows.map((row) => (
              <div
                key={row.topic.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-navy-900 truncate">
                    {row.topic.title}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {row.doneLessons}/{row.totalLessons} concepts ·{' '}
                    {row.accuracy !== null ? (
                      <span
                        className={
                          row.accuracy < 70
                            ? 'text-red-700 font-semibold'
                            : 'text-emerald-700 font-semibold'
                        }
                      >
                        {row.accuracy}% accuracy
                      </span>
                    ) : (
                      'No checks yet'
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStudyTopic(row.topic.id)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Scroll
                  </button>
                  {questions.some((q) => q.topicId === row.topic.id) && (
                    <button
                      type="button"
                      onClick={() => onStartTopicTest(row.topic)}
                      className="min-h-[38px] px-3 rounded-xl bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 inline-flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      Test
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Mock Tests */}
      {examAttempts.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-navy-900">Recent Mock Tests</h2>
          <div className="divide-y divide-slate-100">
            {examAttempts.slice(0, 8).map((ex) => (
              <div key={ex.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium text-slate-900">{ex.title || 'Mock Test'}</div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {ex.correctCount}/{ex.totalQuestions} correct
                  </div>
                </div>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    ex.accuracyPercent >= 70 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {ex.accuracyPercent}%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Account & Settings */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-navy-900">Account</h2>
            <p className="text-xs text-slate-500">{firebaseUser?.email}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="min-h-[40px] px-3.5 rounded-xl border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        <form onSubmit={handleSaveProfile} className="grid sm:grid-cols-3 gap-3 items-end">
          <div>
            <label htmlFor="prog-name" className="block text-xs font-medium text-slate-700 mb-1">
              Name
            </label>
            <input
              id="prog-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prog-lvl" className="block text-xs font-medium text-slate-700 mb-1">
              Level
            </label>
            <select
              id="prog-lvl"
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="EXPERIENCED">Experienced</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <label htmlFor="prog-min" className="block text-xs font-medium text-slate-700 mb-1">
                Min / day
              </label>
              <input
                id="prog-min"
                type="number"
                min={10}
                max={360}
                value={dailyMinutes}
                onChange={(e) => setDailyMinutes(Number(e.target.value) || 30)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 shrink-0"
            >
              {saving ? '...' : 'Save'}
            </button>
          </div>
        </form>
        {savedMsg && <p className="text-xs text-emerald-700">{savedMsg}</p>}

        {!isInstalled && (isInstallable || isIOS) && (
          <div className="pt-2 border-t border-slate-100">
            {isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold hover:bg-slate-200 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowIOSGuide((v) => !v)}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                How to add to iPhone Home Screen
              </button>
            )}
            {showIOSGuide && (
              <p className="text-xs text-slate-600 mt-1.5">
                Tap Share in Safari and select Add to Home Screen.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
