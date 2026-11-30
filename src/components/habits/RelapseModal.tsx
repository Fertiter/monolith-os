import React, { useEffect, useState } from 'react';
import { ShieldAlert, Check, X } from 'lucide-react';
import type { Habit, RelapseTrigger, TimeOfDay } from '../../types';
import { getTimeOfDayFromHour } from '../../utils/dates';

interface RelapseModalProps {
  habit: Habit | null;
  initialMode?: 'RELAPSE' | 'URGE';
  onClose: () => void;
  onDefeatUrge: (habitId: number, note: string) => Promise<void>;
  onConfirmRelapse: (input: {
    habit_id: number;
    trigger: RelapseTrigger;
    time_of_day: TimeOfDay;
    used_counter_action: boolean;
  }) => Promise<void>;
}

const TRIGGERS: RelapseTrigger[] = [
  'Стресс',
  'Усталость',
  'Скука',
  'Окружение',
  'Позднее время',
];

const TIMES_OF_DAY: TimeOfDay[] = ['Утро', 'День', 'Вечер', 'Ночь'];

export const RelapseModal: React.FC<RelapseModalProps> = ({
  habit,
  initialMode = 'RELAPSE',
  onClose,
  onDefeatUrge,
  onConfirmRelapse,
}) => {
  const [selectedTrigger, setSelectedTrigger] = useState<RelapseTrigger | null>(null);
  const [selectedTime, setSelectedTime] = useState<TimeOfDay>(() =>
    getTimeOfDayFromHour(new Date().getHours())
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!habit) return;
    setErrorMsg('');
    const onBack = (e: Event) => {
      e.preventDefault();
      setSelectedTrigger(null);
      onClose();
    };
    window.addEventListener('monolith:hardware-back', onBack);
    return () => window.removeEventListener('monolith:hardware-back', onBack);
  }, [habit, onClose]);

  if (!habit) return null;

  const counterText =
    habit.counter_action || 'Отойти от экрана на 15 минут + 20 отжиманий + стакан воды.';

  const handleConfirm = async (tod: TimeOfDay) => {
    if (!selectedTrigger || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await onConfirmRelapse({
        habit_id: habit.id,
        trigger: selectedTrigger,
        time_of_day: tod,
        used_counter_action: false,
      });
      setSelectedTrigger(null);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Не удалось зафиксировать срыв');
    } finally {
      setBusy(false);
    }
  };

  const handleDefeat = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await onDefeatUrge(habit.id, counterText);
      setSelectedTrigger(null);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка сохранения');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4"
      onClick={() => {
        setSelectedTrigger(null);
        onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] bg-[#09090B] border border-[#27272A] rounded-[6px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#121215] border-b border-[#27272A] flex items-center justify-between shrink-0">
          <div
            className={`flex items-center gap-2 font-mono text-xs font-semibold ${
              initialMode === 'URGE' ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            {initialMode === 'URGE' ? 'ПОДАВЛЕНИЕ ПОЗЫВА' : 'ПРОТОКОЛ СРЫВА'} // {habit.name}
          </div>
          <button
            onClick={() => {
              setSelectedTrigger(null);
              onClose();
            }}
            className="p-1 text-zinc-400 hover:text-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div className="px-3 py-2 bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-[4px] font-mono text-xs text-[#EF4444]">
              {errorMsg}
            </div>
          )}
          <div className="bg-[#121215] border border-[#10B981]/40 rounded-[4px] p-3.5 space-y-2.5">
            <div className="font-mono text-[10px] tracking-wider text-[#10B981] font-semibold">
              АВТОМАТИЧЕСКОЕ КОНТР-ДЕЙСТВИЕ (ВЫПОЛНИ СЕЙЧАС):
            </div>
            <div className="text-sm text-zinc-100 font-medium leading-snug">
              {counterText}
            </div>
            <button
              type="button"
              onClick={handleDefeat}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[3px] transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              КОНТР-ДЕЙСТВИЕ ВЫПОЛНЕНО · ПОЗЫВ ОТБИТ (+1 К ВОЛЕ)
            </button>
          </div>

          <div className="border-t border-[#27272A] pt-3 space-y-3">
            <div className="font-mono text-[11px] text-zinc-400">
              ЕСЛИ СРЫВ ПРОИЗОШЕЛ — ФИКСАЦИЯ В 2 КЛИКА (ОБНУЛИТ ТАЙМЕР):
            </div>

            <div>
              <div className="font-mono text-[10px] text-zinc-500 mb-1.5">
                1. ВЫБЕРИТЕ ТРИГГЕР СРЫВА:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {TRIGGERS.map((trig) => (
                  <button
                    key={trig}
                    type="button"
                    onClick={() => setSelectedTrigger(trig)}
                    className={`px-3 py-2 rounded-[3px] border text-xs text-left transition-colors ${
                      selectedTrigger === trig
                        ? 'bg-[#EF4444]/20 border-[#EF4444] text-zinc-100 font-semibold'
                        : 'bg-[#121215] border-[#27272A] text-zinc-300 hover:bg-[#18181B]'
                    }`}
                  >
                    {trig}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] text-zinc-500 mb-1.5">
                2. ВРЕМЯ СУТОК (КЛИК ПОДТВЕРДИТ СРЫВ):
              </div>
              <div className="grid grid-cols-4 gap-2">
                {TIMES_OF_DAY.map((tod) => (
                  <button
                    key={tod}
                    type="button"
                    disabled={!selectedTrigger}
                    onClick={() => {
                      setSelectedTime(tod);
                      handleConfirm(tod);
                    }}
                    className={`px-3 py-2 rounded-[3px] border text-xs font-medium transition-colors ${
                      !selectedTrigger
                        ? 'bg-[#121215] border-[#27272A] text-zinc-600 cursor-not-allowed'
                        : selectedTime === tod
                        ? 'bg-[#EF4444] border-[#EF4444] text-zinc-950 font-bold'
                        : 'bg-[#121215] border-[#EF4444]/50 text-zinc-200 hover:bg-[#EF4444] hover:text-zinc-950'
                    }`}
                  >
                    {tod}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
