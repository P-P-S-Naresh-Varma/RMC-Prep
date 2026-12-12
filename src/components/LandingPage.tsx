import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { CourseModule, Topic } from '../lib/types';

interface LandingPageProps {
  isAuthenticated: boolean;
  modules: CourseModule[];
  topics: Topic[];
  questionCount: number;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onEnterWorkspace: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  isAuthenticated,
  modules,
  topics,
  questionCount,
  onOpenAuth,
  onEnterWorkspace,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <span className="font-display text-base font-bold tracking-tight text-navy-900 whitespace-nowrap">
            RMC Exam Accelerator
          </span>
          <button
            type="button"
            onClick={() => (isAuthenticated ? onEnterWorkspace() : onOpenAuth('login'))}
            className="min-h-[40px] px-4 rounded-xl bg-navy-900 text-white text-xs sm:text-sm font-semibold hover:bg-navy-800 transition-colors whitespace-nowrap"
          >
            {isAuthenticated ? 'Open App' : 'Sign In'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12">
        <div className="max-w-xl w-full space-y-7">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-blue-700">
              Oracle Risk Management Cloud (1Z0-1058) · Study Tool
            </p>
            <h1
              className="font-display font-bold text-navy-900 tracking-tight leading-[1.12]"
              style={{ fontSize: 'clamp(1.85rem, 4vw, 2.75rem)', textWrap: 'balance' }}
            >
              Learn Faster. Practise Smarter.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Scroll bite-sized FRC, Security, AAC, and AFC concepts, drill real 1Z0-1058 checks,
              take timed mock tests, and track weak areas in one focused workspace.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() => (isAuthenticated ? onEnterWorkspace() : onOpenAuth('register'))}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {isAuthenticated ? 'Continue Studying' : 'Start Learning'}
              <ArrowRight className="w-4 h-4" />
            </button>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[48px] px-6 py-3 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors inline-flex items-center justify-center whitespace-nowrap"
              >
                Sign In
              </button>
            )}
          </div>

          <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 tabular-nums">
            <span>
              <strong className="text-navy-900">{modules.length}</strong> modules
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-navy-900">{topics.length}</strong> topics
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-navy-900">{questionCount}</strong> questions
            </span>
            <span aria-hidden="true">·</span>
            <span>Timed mock tests</span>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto text-[11px] text-slate-500">
          Independent study tool for Oracle Risk Management Cloud (1Z0-1058) preparation. Not
          affiliated with or endorsed by Oracle Corporation. Scores do not guarantee exam results.
        </div>
      </footer>
    </div>
  );
};
