import React, { useEffect, useState } from 'react';
import { Sparkles, X, Check } from 'lucide-react';
import type { ScheduledSuggestion } from '../../types';

interface AiAutoScheduleModalProps {
  open: boolean;
  date: string;
  onClose: () => void;
  onApplied: () => Promise<void>;
}

export const AiAutoScheduleModal: React.FC<AiAutoScheduleModalProps> = ({
  open,
  date,
  onClose,
  onApplied,
}) => {
  const [rawGoals, setRawGoals] = useState(
    'Архитектурный рефакторинг API\nТренировка / ОФП\nРазбор финансовых отчетов'
  );
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [suggestions, setSuggestions] = useState<ScheduledSuggestion[]>([]);
  const [rationale, setRationale] = useState('');
  const [provider, setProvider] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    const onBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('monolith:hardware-back', onBack);
    return () => window.removeEventListener('monolith:hardware-back', onBack);
  }, [open, onClose]);

  if (!open) return null;

  const handleGenerate = async () => {
    if (!rawGoals.trim() || loading) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await window.monolith.aiAutoSchedule({ date, rawGoals });
      setSuggestions(res.suggestions);
      setRationale(res.rationale);
      setProvider(res.provider);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка генерации расписания');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async () => {
    if (suggestions.length === 0 || applying) return;
    setApplying(true);
    setErrorMsg('');
    try {
      await window.monolith.applySuggestedSchedule(date, suggestions);
      await onApplied();
      setSuggestions([]);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка применения слотов');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] bg-[#09090B] border border-[#27272A] rounded-[6px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#121215] border-b border-[#27272A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold text-zinc-100">
            <Sparkles className="w-4 h-4 text-[#10B981]" />
            ИИ АВТО-ПЛАНИРОВЩИК // {date}
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-zinc-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div className="px-3 py-2 bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-[4px] font-mono text-xs text-[#EF4444]">
              {errorMsg}
            </div>
          )}
          <div>
            <label className="block font-mono text-[11px] text-zinc-400 mb-1.5">
              СПИСОК ЦЕЛЕЙ (КАЖДАЯ С НОВОЙ СТРОКИ):
            </label>
            <textarea
              rows={4}
              value={rawGoals}
              onChange={(e) => setRawGoals(e.target.value)}
              className="w-full bg-[#121215] border border-[#27272A] rounded-[4px] p-3 text-xs text-zinc-100 focus:outline-none focus:border-zinc-500"
              placeholder="Введите задачи на день..."
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] text-zinc-500">
              {provider ? `ДВИЖОК: ${provider}` : 'УЧИТЫВАЕТ СВОБОДНЫЕ ОКНА И ИСТОРИЧЕСКИЕ ПИКИ КПД'}
            </span>
            <button
              onClick={handleGenerate}
              disabled={loading}
              className="px-4 py-2 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] text-zinc-100 font-mono text-xs font-semibold rounded-[4px]"
            >
              {loading ? 'РАСЧЕТ...' : 'РАСПРЕДЕЛИТЬ СЛОТЫ'}
            </button>
          </div>

          {suggestions.length > 0 && (
            <div className="space-y-2.5 border-t border-[#27272A] pt-3">
              {rationale && (
                <div className="text-xs text-zinc-400 bg-[#121215] border border-[#27272A] p-2.5 rounded-[4px]">
                  {rationale}
                </div>
              )}
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {suggestions.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 px-3 py-2 bg-[#121215] border border-[#27272A] rounded-[4px]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-zinc-100 font-medium truncate">
                        {s.title}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-500 truncate">
                        {s.category} · {s.rationale}
                      </div>
                    </div>
                    <div className="font-mono text-xs text-[#10B981] shrink-0 tabular-nums">
                      {s.start_time} – {s.end_time}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end pt-1">
                <button
                  onClick={handleApply}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
                >
                  <Check className="w-3.5 h-3.5" />
                  ПРИМЕНИТЬ В РАСПИСАНИЕ
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
