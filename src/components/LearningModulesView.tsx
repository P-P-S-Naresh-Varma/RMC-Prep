import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Play, Search } from 'lucide-react';
import type {
  CourseModule,
  LearningProgressRecord,
  Lesson,
  QuestionItem,
  Subject,
  Topic,
} from '../lib/types';

interface LearningModulesViewProps {
  subjects: Subject[];
  modules: CourseModule[];
  topics: Topic[];
  lessons: Lesson[];
  questions: QuestionItem[];
  learningProgress: LearningProgressRecord[];
  onOpenTopic: (topicId: string) => void;
  onStartTopicTest?: (topic: Topic) => void;
}

export const LearningModulesView: React.FC<LearningModulesViewProps> = ({
  subjects,
  modules,
  topics,
  lessons,
  questions,
  learningProgress,
  onOpenTopic,
  onStartTopicTest,
}) => {
  const [search, setSearch] = useState('');
  const completedLessonIds = new Set(
    learningProgress.filter((p) => p.completed).map((p) => p.lessonId),
  );
  const normalizedQuery = search.trim().toLowerCase();

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-xl font-bold text-navy-900 tracking-tight">
          Curriculum Topics
        </h1>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search topics..."
            aria-label="Search topics"
            className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-6">
        {subjects.map((subject) => {
          const subjModules = modules.filter((m) => m.subjectId === subject.id);
          const visibleModules = subjModules
            .map((mod) => {
              const modTopics = topics.filter((t) => {
                if (t.moduleId !== mod.id) return false;
                if (!normalizedQuery) return true;
                return (
                  t.title.toLowerCase().includes(normalizedQuery) ||
                  mod.title.toLowerCase().includes(normalizedQuery) ||
                  subject.title.toLowerCase().includes(normalizedQuery)
                );
              });
              return { mod, modTopics };
            })
            .filter(({ modTopics }) => modTopics.length > 0);

          if (visibleModules.length === 0) return null;

          return (
            <div key={subject.id} className="space-y-3">
              <div className="px-1">
                <h2 className="font-display text-sm font-bold text-blue-700">{subject.title}</h2>
              </div>

              {visibleModules.map(({ mod, modTopics }) => (
                <section
                  key={mod.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
                >
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-slate-50/70">
                    <h3 className="font-display text-xs font-bold text-navy-900">{mod.title}</h3>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {modTopics.map((topic) => {
                      const topicLessons = lessons.filter((l) => l.topicId === topic.id);
                      const topicQs = questions.filter((q) => q.topicId === topic.id);
                      const done = topicLessons.filter((l) =>
                        completedLessonIds.has(l.id),
                      ).length;
                      const isDone = topicLessons.length > 0 && done === topicLessons.length;

                      return (
                        <div
                          key={topic.id}
                          className="p-4 sm:px-5 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenTopic(topic.id)}
                            className="min-w-0 flex-1 text-left group"
                          >
                            <div className="flex items-center gap-2">
                              {isDone ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                              )}
                              <span className="text-sm font-semibold text-navy-900 group-hover:text-blue-700 truncate">
                                {topic.title}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums mt-0.5 pl-6">
                              {done}/{topicLessons.length} concepts · {topicQs.length} Qs
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenTopic(topic.id)}
                              className="min-h-[38px] px-3 rounded-xl bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800"
                            >
                              Scroll
                            </button>
                            {onStartTopicTest && topicQs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => onStartTopicTest(topic)}
                                aria-label={`Test ${topic.title}`}
                                className="min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                              >
                                <Play className="w-3 h-3" />
                                Test
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
