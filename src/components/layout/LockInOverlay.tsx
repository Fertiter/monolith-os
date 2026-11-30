import React, { useEffect, useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import type { Task } from '../../types';
import { formatCountdownSeconds, timeToMinutes } from '../../utils/dates';

interface LockInOverlayProps {
  task: Task | null;
  nowMs: number;
  onComplete: (taskId: number) => Promise<void>;
  onExit: () => void;
}

export const LockInOverlay: React.FC<LockInOverlayProps> = ({
  task,
  nowMs,
  onComplete,
  onExit,
}) => {
  const [confirmExit, setConfirmExit] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmExit || !task) {
          onExit();
        } else {
          setConfirmExit(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmExit, onExit, task]);

  if (!task) {
    return (
      <div className="monolith-force-dark fixed inset-0 z-50 bg-[#09090B] flex flex-col items-center justify-center p-8 select-none">
        <div className="font-mono text-xs text-zinc-500 tracking-widest mb-4">
          РЕЖИМ ФОКУСА // НЕТ АКТИВНОГО СЛОТА
        </div>
        <button
          onClick={onExit}
          className="px-4 py-2 bg-[#121215] border border-[#27272A] text-zinc-200 font-mono text-xs rounded-[4px]"
        >
          ВЫХОД [ESC]
        </button>
      </div>
    );
  }

  const now = new Date(nowMs);
  const nowSecOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const startSec = timeToMinutes(task.start_time) * 60;
  const endSec = timeToMinutes(task.end_time) * 60;
  const totalDuration = Math.max(1, endSec - startSec);
  const remainingSec = Math.max(0, endSec - nowSecOfDay);
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round(((nowSecOfDay - startSec) / totalDuration) * 100))
  );

  return (
    <div className="monolith-force-dark fixed inset-0 z-50 bg-[#09090B] flex flex-col justify-between p-6 md:p-8 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] select-none">
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-2 font-mono text-xs text-[#10B981] tracking-[0.18em]">
          <Lock className="w-3.5 h-3.5" />
          РЕЖИМ ПОЛНОГО ФОКУСА (LOCK-IN)
        </div>

        {confirmExit ? (
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-[#EF4444]">
              ПРЕРВАТЬ ФОКУС-СЕССИЮ?
            </span>
            <button
              onClick={onExit}
              className="px-2.5 py-1 bg-[#EF4444]/15 border border-[#EF4444]/50 text-[#EF4444] font-mono text-[11px] rounded-[2px]"
            >
              ВЫЙТИ
            </button>
            <button
              onClick={() => setConfirmExit(false)}
              className="px-2.5 py-1 bg-[#121215] border border-[#27272A] text-zinc-300 font-mono text-[11px] rounded-[2px]"
            >
              ВЕРНУТЬСЯ
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmExit(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] text-zinc-400 font-mono text-[11px] rounded-[3px]"
          >
            <X className="w-3 h-3" />
            ESC
          </button>
        )}
      </div>

      <div className="max-w-3xl mx-auto w-full text-center space-y-8">
        <div className="space-y-3">
          <div className="font-mono text-xs text-zinc-500 tracking-[0.2em]">
            {task.start_time} – {task.end_time} · {task.category}
          </div>
          <h1 className="text-2xl md:text-4xl font-semibold text-zinc-100 tracking-tight leading-snug">
            {task.title}
          </h1>
        </div>

        <div className="font-mono text-6xl md:text-8xl font-bold text-zinc-100 tabular-nums tracking-tight">
          {formatCountdownSeconds(remainingSec)}
        </div>

        <div className="max-w-md mx-auto space-y-2">
          <div className="h-1.5 bg-[#121215] border border-[#27272A] rounded-[2px] overflow-hidden">
            <div
              className="h-full bg-[#10B981] transition-all duration-1000"
              style={{ width: `${elapsedPct}%` }}
            />
          </div>
          <div className="flex justify-between font-mono text-[11px] text-zinc-500 tabular-nums">
            <span>ПРОШЛО {elapsedPct}%</span>
            <span>ОСТАЛОСЬ {100 - elapsedPct}%</span>
          </div>
        </div>

        <div>
          <button
            onClick={async () => {
              await onComplete(task.id);
              onExit();
            }}
            className="inline-flex items-center gap-2.5 min-h-[44px] px-8 py-3.5 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-sm font-bold tracking-wider rounded-[4px] transition-colors"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            ЗАВЕРШИТЬ СЛОТ (ВЫПОЛНЕНО)
          </button>
        </div>
      </div>

      <div className="text-center font-mono text-[11px] text-zinc-600">
        ЖЕСТКИЙ РЕЖИМ: ПО ИСТЕЧЕНИИ ТАЙМЕРА БЕЗ ЗАКРЫТИЯ СЛОТ АВТОМАТИЧЕСКИ ПОЛУЧИТ СТАТУС FAILED
      </div>
    </div>
  );
};
