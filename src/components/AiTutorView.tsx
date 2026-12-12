import React, { useMemo, useState } from 'react';
import { AlertCircle, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { Lesson, QuestionAttemptRecord, Topic } from '../lib/types';

interface AiTutorViewProps {
  topics: Topic[];
  lessons: Lesson[];
  questionAttempts: QuestionAttemptRecord[];
  initialTopicId?: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

const STARTER_PROMPTS = [
  'Explain this topic simply',
  'Watch-outs & dump conflicts here',
  'Compare Security Console vs Perspectives',
  'Key exam traps & workflows here',
];

export const AiTutorView: React.FC<AiTutorViewProps> = ({
  topics,
  lessons,
  questionAttempts,
  initialTopicId,
}) => {
  const { getIdToken } = useAuth();
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    initialTopicId || topics[0]?.id || 'ALL',
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const weakTopicIds = useMemo(() => {
    return topics
      .map((t) => {
        const att = questionAttempts.filter((a) => a.topicId === t.id);
        if (att.length === 0) return null;
        const pct = Math.round((att.filter((a) => a.isCorrect).length / att.length) * 100);
        return pct < 75 ? t.id : null;
      })
      .filter((x): x is string => Boolean(x))
      .slice(0, 6);
  }, [topics, questionAttempts]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim().slice(0, 800);
    if (trimmed.length < 2 || loading) return;

    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-8),
          topicId: selectedTopicId,
          weakTopicIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI Tutor could not respond.');

      setMessages([...nextHistory, { role: 'model', text: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Tutor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-xl font-bold text-navy-900 tracking-tight">Ask AI</h1>

        <select
          aria-label="Focus topic for AI tutor"
          value={selectedTopicId}
          onChange={(e) => setSelectedTopicId(e.target.value)}
          className="min-h-[42px] sm:w-64 rounded-xl border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="ALL">All RMC Topics</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl flex flex-col min-h-[400px] max-h-[66vh]">
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {messages.length === 0 ? (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Ask about any FRC, Security, AAC, or AFC concept.</span>
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                {STARTER_PROMPTS.map((prompt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="text-left p-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-blue-400 text-xs font-medium text-slate-800 transition-colors min-h-[44px]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-navy-900 text-white'
                      : 'bg-slate-100 text-slate-900 border border-slate-200'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-3 text-xs text-slate-500 bg-slate-50 border border-slate-200">
                Checking study notes...
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 sm:p-4 border-t border-slate-200 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            maxLength={800}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about a rule, filter order, or workflow..."
            aria-label="Ask AI study coach"
            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length < 2}
            aria-label="Send message"
            className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
