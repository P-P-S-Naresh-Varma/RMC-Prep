import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart2,
  BookOpen,
  Flame,
  Layers,
  LogOut,
  Mail,
  RefreshCw,
  Sparkles,
  Target,
  WifiOff,
} from 'lucide-react';
import { AiTutorView } from './components/AiTutorView';
import { AuthModal } from './components/AuthModal';
import { DoomScrollLearnView } from './components/DoomScrollLearnView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { LearningModulesView } from './components/LearningModulesView';
import { MockExamView } from './components/MockExamView';
import { PracticeEngineView } from './components/PracticeEngineView';
import { ProgressView } from './components/ProgressView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import {
  RMC_ASSESSMENT_PRESETS,
  RMC_FLASHCARDS,
  RMC_LESSONS,
  RMC_MODULES,
  RMC_QUESTIONS,
  RMC_SUBJECTS,
  RMC_TOPICS,
} from './data/rmcCurriculum';
import { useOnlineStatus } from './hooks/usePWA';
import { loadUserTelemetry } from './lib/firestoreData';
import type {
  AppSection,
  BookmarkRecord,
  ExamAttemptRecord,
  LearningProgressRecord,
  QuestionAttemptRecord,
  Topic,
} from './lib/types';

function EmailVerificationGate() {
  const {
    firebaseUser,
    resendVerificationEmail,
    refreshVerification,
    logout,
    authError,
  } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleResend = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await resendVerificationEmail();
      setNotice('Verification link sent.');
    } catch {
      // handled in AuthContext
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const verified = await refreshVerification();
      if (!verified) {
        setNotice('Not verified yet. Click the link in your email first.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-sm w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3 text-navy-900">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-base font-bold">Verify Email</h1>
            <p className="text-xs text-slate-500">{firebaseUser?.email}</p>
          </div>
        </div>

        <p className="text-sm text-slate-600">
          Confirm your email link to open your study workspace.
        </p>

        {authError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {authError}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
            {notice}
          </div>
        )}

        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleRefresh}
            className="w-full min-h-[44px] rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            I Verified — Continue
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleResend}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
          >
            Resend Email
          </button>

          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[40px] rounded-xl text-slate-600 text-xs font-medium hover:bg-slate-100"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

function AppWorkspace() {
  const {
    firebaseUser,
    profile,
    authReady,
    needsEmailVerification,
    logout,
  } = useAuth();
  const isOnline = useOnlineStatus();

  const [section, setSection] = useState<AppSection>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  const [feedTopicId, setFeedTopicId] = useState<string>('ALL');
  const [testSubTab, setTestSubTab] = useState<'mock' | 'practice'>('mock');
  const [mockInitialTopic, setMockInitialTopic] = useState<Topic | null>(null);

  const [learningProgress, setLearningProgress] = useState<LearningProgressRecord[]>([]);
  const [questionAttempts, setQuestionAttempts] = useState<QuestionAttemptRecord[]>([]);
  const [examAttempts, setExamAttempts] = useState<ExamAttemptRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);

  const isAuthenticated = Boolean(firebaseUser && firebaseUser.emailVerified);

  const loadTelemetry = useCallback(async () => {
    if (!isAuthenticated || !firebaseUser) return;
    try {
      const telemetry = await loadUserTelemetry(firebaseUser.uid);
      setLearningProgress(telemetry.learningProgress);
      setQuestionAttempts(telemetry.questionAttempts);
      setExamAttempts(telemetry.examAttempts);
      setBookmarks(telemetry.bookmarks);
    } catch {
      // Non-blocking telemetry load; user can still study hardcoded curriculum
    }
  }, [firebaseUser, isAuthenticated]);

  useEffect(() => {
    if (!authReady) return;
    void loadTelemetry();
  }, [authReady, loadTelemetry]);

  useEffect(() => {
    if (isAuthenticated && section === 'landing') {
      setSection('feed');
    } else if (!isAuthenticated && section !== 'landing') {
      setSection('landing');
    }
  }, [isAuthenticated, section]);

  const navigateTo = (next: AppSection) => {
    if (!isAuthenticated && next !== 'landing') {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    setSection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTopicFeed = (topicId: string) => {
    setFeedTopicId(topicId);
    navigateTo('feed');
  };

  const handleStartTopicTest = (topic: Topic) => {
    setMockInitialTopic(topic);
    setTestSubTab('mock');
    navigateTo('tests');
  };

  const handleBookmarkChanged = (itemId: string, record: BookmarkRecord | null) => {
    setBookmarks((prev) => {
      const filtered = prev.filter((b) => b.itemId !== itemId);
      return record ? [record, ...filtered] : filtered;
    });
  };

  const handleProgressUpdated = (record: LearningProgressRecord) => {
    setLearningProgress((prev) => {
      const idx = prev.findIndex((p) => p.lessonId === record.lessonId);
      if (idx === -1) return [...prev, record];
      const next = [...prev];
      next[idx] = record;
      return next;
    });
  };

  const navItems: { id: AppSection; label: string; icon: React.ReactNode }[] = useMemo(
    () => [
      { id: 'feed', label: 'Learn', icon: <Flame className="w-4 h-4" /> },
      { id: 'modules', label: 'Topics', icon: <Layers className="w-4 h-4" /> },
      { id: 'tests', label: 'Mock Tests', icon: <Target className="w-4 h-4" /> },
      { id: 'progress', label: 'Progress', icon: <BarChart2 className="w-4 h-4" /> },
    ],
    [],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-7 h-7 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (needsEmailVerification) {
    return <EmailVerificationGate />;
  }

  if (section === 'landing' || !isAuthenticated || !firebaseUser) {
    return (
      <>
        <LandingPage
          isAuthenticated={isAuthenticated}
          modules={RMC_MODULES}
          topics={RMC_TOPICS}
          questionCount={RMC_QUESTIONS.length}
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
          onEnterWorkspace={() => navigateTo('feed')}
        />
        <AuthModal
          isOpen={authModalOpen}
          initialMode={authModalMode}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={() => setSection('feed')}
        />
      </>
    );
  }

  const renderMainContent = () => {
    switch (section) {
      case 'feed':
        return (
          <DoomScrollLearnView
            userId={firebaseUser.uid}
            subjects={RMC_SUBJECTS}
            topics={RMC_TOPICS}
            lessons={RMC_LESSONS}
            questions={RMC_QUESTIONS}
            flashcards={RMC_FLASHCARDS}
            learningProgress={learningProgress}
            questionAttempts={questionAttempts}
            bookmarks={bookmarks}
            streakDays={profile?.streakDays}
            selectedTopicId={feedTopicId}
            onSelectTopic={setFeedTopicId}
            onProgressUpdated={handleProgressUpdated}
            onAttemptSaved={(rec) => setQuestionAttempts((prev) => [rec, ...prev])}
            onBookmarkChanged={handleBookmarkChanged}
            onStartTopicTest={handleStartTopicTest}
          />
        );
      case 'modules':
        return (
          <LearningModulesView
            subjects={RMC_SUBJECTS}
            modules={RMC_MODULES}
            topics={RMC_TOPICS}
            lessons={RMC_LESSONS}
            questions={RMC_QUESTIONS}
            learningProgress={learningProgress}
            onOpenTopic={handleOpenTopicFeed}
            onStartTopicTest={handleStartTopicTest}
          />
        );
      case 'tests':
        return (
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setTestSubTab('mock')}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors ${
                  testSubTab === 'mock'
                    ? 'bg-white text-navy-900 shadow-xs'
                    : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                Timed Mock Tests
              </button>
              <button
                type="button"
                onClick={() => setTestSubTab('practice')}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors ${
                  testSubTab === 'practice'
                    ? 'bg-white text-navy-900 shadow-xs'
                    : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                Quick Drill
              </button>
            </div>

            {testSubTab === 'mock' ? (
              <MockExamView
                userId={firebaseUser.uid}
                subjects={RMC_SUBJECTS}
                topics={RMC_TOPICS}
                questions={RMC_QUESTIONS}
                assessments={RMC_ASSESSMENT_PRESETS}
                initialTopicAssessment={mockInitialTopic}
                onClearInitialAssessment={() => setMockInitialTopic(null)}
                onExamCompleted={(attempt) => setExamAttempts((prev) => [attempt, ...prev])}
                onOpenTopic={handleOpenTopicFeed}
              />
            ) : (
              <PracticeEngineView
                userId={firebaseUser.uid}
                topics={RMC_TOPICS}
                questions={RMC_QUESTIONS}
                bookmarks={bookmarks}
                questionAttempts={questionAttempts}
                onAttemptSaved={(rec) => setQuestionAttempts((prev) => [rec, ...prev])}
                onBookmarkChanged={handleBookmarkChanged}
              />
            )}
          </div>
        );
      case 'progress':
        return (
          <ProgressView
            topics={RMC_TOPICS}
            lessons={RMC_LESSONS}
            questions={RMC_QUESTIONS}
            learningProgress={learningProgress}
            questionAttempts={questionAttempts}
            examAttempts={examAttempts}
            onStudyTopic={handleOpenTopicFeed}
            onStartTopicTest={handleStartTopicTest}
          />
        );
      case 'ai-tutor':
        return (
          <AiTutorView
            topics={RMC_TOPICS}
            lessons={RMC_LESSONS}
            questionAttempts={questionAttempts}
            initialTopicId={feedTopicId === 'ALL' ? undefined : feedTopicId}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Minimal Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-56 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-5 h-14 border-b border-slate-200 flex items-center">
          <button
            type="button"
            onClick={() => navigateTo('feed')}
            className="font-display font-bold text-navy-900 text-sm tracking-tight whitespace-nowrap"
          >
            RMC Exam Prep
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-medium flex items-center gap-2.5 transition-colors text-left ${
                  active
                    ? 'bg-navy-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => navigateTo('ai-tutor')}
              className={`w-full min-h-[40px] px-3 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors text-left ${
                section === 'ai-tutor'
                  ? 'bg-navy-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Ask AI</span>
            </button>
          </div>
        </nav>

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[38px] px-3 rounded-xl text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Compact Mobile Header */}
      <header className="md:hidden sticky top-0 z-30 h-13 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between pt-safe">
        <button
          type="button"
          onClick={() => navigateTo('feed')}
          className="font-display font-bold text-navy-900 text-sm tracking-tight whitespace-nowrap"
        >
          RMC Exam Prep
        </button>

        <button
          type="button"
          onClick={() => navigateTo('ai-tutor')}
          aria-label="Ask AI"
          className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
            section === 'ai-tutor'
              ? 'bg-navy-900 text-white'
              : 'bg-slate-100 text-slate-700'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          AI
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 md:pb-8">
        {!isOnline && (
          <div className="max-w-2xl mx-auto mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 flex items-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Offline — cards readable, grading resumes online.</span>
          </div>
        )}

        {renderMainContent()}
      </main>

      {/* Mobile Bottom 4-Tab Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-15 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 pb-safe"
      >
        {(
          [
            { id: 'feed', label: 'Learn', icon: <BookOpen className="w-5 h-5" /> },
            { id: 'modules', label: 'Topics', icon: <Layers className="w-5 h-5" /> },
            { id: 'tests', label: 'Tests', icon: <Target className="w-5 h-5" /> },
            { id: 'progress', label: 'Progress', icon: <BarChart2 className="w-5 h-5" /> },
          ] as const
        ).map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateTo(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                active ? 'text-blue-700 font-semibold' : 'text-slate-500'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
