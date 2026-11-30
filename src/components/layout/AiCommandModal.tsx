import React, { useEffect, useRef, useState } from 'react';
import { Send, Terminal, X, Cpu } from 'lucide-react';
import type { BehavioralFactsSnapshot } from '../../types';
import { formatMoney } from '../../utils/format';

interface AiCommandModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateToAudit: () => void;
  currency: string;
}

interface ChatEntry {
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

const QUICK_PROMPTS = [
  'Где я сильнее всего сливаю время и деньги за последние 30 дней?',
  'Разбери связь между моими утренними провалами и срывами.',
  'Выдай жесткий вердикт по моей финансовой рациональности сейчас.',
];

export const AiCommandModal: React.FC<AiCommandModalProps> = ({
  open,
  onClose,
  onNavigateToAudit,
  currency,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [snapshot, setSnapshot] = useState<BehavioralFactsSnapshot | null>(null);
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 40);
    window.monolith.getBehavioralSnapshot().then(setSnapshot).catch(() => {});
    const onBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('monolith:hardware-back', onBack);
    return () => window.removeEventListener('monolith:hardware-back', onBack);
  }, [open, onClose]);

  if (!open) return null;

  const submitQuestion = async (q: string) => {
    const clean = q.trim();
    if (!clean || loading) return;
    setInput('');
    setHistory((prev) => [...prev, { role: 'user', text: clean }]);
    setLoading(true);
    try {
      const res = await window.monolith.askAiAnalyst(clean);
      setHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          meta: `${res.provider} // ${res.model}`,
        },
      ]);
    } catch (err: any) {
      setHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `ОШИБКА: ${err?.message || 'Не удалось получить ответ от ИИ-аналитика'}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-start justify-center pt-10 sm:pt-16 px-3 sm:px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#09090B] border border-[#27272A] rounded-[6px] shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#121215] border-b border-[#27272A] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-4 h-4 text-[#10B981]" />
            <span className="font-mono text-xs font-semibold tracking-wider text-zinc-100">
              ИИ-АНАЛИТИК // ПРЯМОЙ ДОСТУП К SQLITE
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onClose();
                onNavigateToAudit();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-zinc-200"
            >
              <Cpu className="w-3 h-3 text-[#10B981]" />
              ПОЛНЫЙ АУДИТ
            </button>
            <button
              onClick={onClose}
              className="p-1 text-zinc-400 hover:text-zinc-100"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {snapshot && (
          <div className="px-4 py-2 bg-[#09090B] border-b border-[#27272A] grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px] tabular-nums">
            <div>
              <span className="text-zinc-500">ЗАДАЧИ 30Д: </span>
              <span className="text-zinc-200">{snapshot.stats30d.taskRatePct}%</span>
            </div>
            <div>
              <span className="text-zinc-500">СРЫВЫ: </span>
              <span className={snapshot.stats30d.relapseCount > 0 ? 'text-[#EF4444]' : 'text-[#10B981]'}>
                {snapshot.stats30d.relapseCount}
              </span>
            </div>
            <div>
              <span className="text-zinc-500">WASTE 30Д: </span>
              <span className="text-[#EF4444]">
                {formatMoney(snapshot.stats30d.totalWaste, currency)}
              </span>
            </div>
            <div>
              <span className="text-zinc-500">ТРИГГЕР: </span>
              <span className="text-zinc-200">{snapshot.stats30d.topTrigger}</span>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px]">
          {history.length === 0 ? (
            <div className="space-y-3">
              <div className="font-mono text-[11px] text-zinc-500">
                ПРЯМОЙ ЗАПРОС К ПОВЕДЕНЧЕСКОМУ АНАЛИТИКУ (ПО ДАННЫМ SQLITE):
              </div>
              <div className="grid gap-2">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    onClick={() => submitQuestion(qp)}
                    className="text-left px-3 py-2.5 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] text-xs text-zinc-300 transition-colors"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            history.map((item, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-[4px] border text-xs leading-relaxed ${
                  item.role === 'user'
                    ? 'bg-[#18181B] border-[#27272A] text-zinc-100 ml-12'
                    : 'bg-[#121215] border-[#27272A] text-zinc-200 mr-6'
                }`}
              >
                <div className="flex items-center justify-between mb-1 font-mono text-[10px] text-zinc-500">
                  <span>{item.role === 'user' ? 'ЗАПРОС' : 'ВЕРДИКТ'}</span>
                  {item.meta && <span>{item.meta}</span>}
                </div>
                <div className="whitespace-pre-wrap">{item.text}</div>
              </div>
            ))
          )}
          {loading && (
            <div className="p-3 bg-[#121215] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-400">
              АНАЛИЗ ДАННЫХ SQLITE...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(input);
          }}
          className="p-3 bg-[#121215] border-t border-[#27272A] flex items-center gap-2"
        >
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Задать вопрос аналитику по задачам, срывам, финансам..."
            className="flex-1 bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#10B981] disabled:bg-[#18181B] disabled:text-zinc-600 text-zinc-950 font-mono text-xs font-semibold rounded-[4px] transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            ЗАПРОС
          </button>
        </form>
      </div>
    </div>
  );
};
