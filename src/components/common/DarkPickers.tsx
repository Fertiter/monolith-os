import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { DAYS_MON_SUN, MONTHS_RU, MONTHS_RU_FULL, getTodayStr, pad2 } from '../../utils/dates';
import { useFloatingPopover } from './floatingCoords';

interface DarkDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (date: string) => void;
  className?: string;
  align?: 'left' | 'right';
}

export const DarkDatePicker: React.FC<DarkDatePickerProps> = ({
  value,
  onChange,
  className = '',
  align = 'left',
}) => {
  const { open, setOpen, triggerRef, popoverRef, coords } = useFloatingPopover(256, 300, align);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : getTodayStr();
  const [viewYear, setViewYear] = useState(() => Number(parsed.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(parsed.slice(5, 7)) - 1);

  useEffect(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setViewYear(Number(value.slice(0, 4)));
      setViewMonth(Number(value.slice(5, 7)) - 1);
    }
  }, [value]);

  const firstDow = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
  const todayStr = getTodayStr();

  const cells: { label: number; dateStr: string; inMonth: boolean }[] = [];
  for (let i = firstDow - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const dt = new Date(viewYear, viewMonth - 1, d);
    cells.push({ label: d, dateStr: getTodayStr(dt), inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      label: d,
      dateStr: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`,
      inMonth: true,
    });
  }
  while (cells.length % 7 !== 0) {
    const d = cells.length - (firstDow + daysInMonth) + 1;
    const dt = new Date(viewYear, viewMonth + 1, d);
    cells.push({ label: d, dateStr: getTodayStr(dt), inMonth: false });
  }

  const stepMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  };

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full inline-flex items-center justify-between gap-2 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] px-2.5 py-1.5 font-mono text-xs text-zinc-100 tabular-nums transition-colors"
      >
        <span>{parsed}</span>
        <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ position: 'fixed', top: coords.top, left: coords.left, zIndex: 9999 }}
            className="w-[256px] bg-[#09090B] border border-[#27272A] rounded-[6px] p-3 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-2.5">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                className="p-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-300"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-semibold text-zinc-100">
                  {MONTHS_RU_FULL[viewMonth]}
                </span>
                <select
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="bg-[#121215] border border-[#27272A] rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] text-zinc-200"
                >
                  {[2023, 2024, 2025, 2026, 2027, 2028].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => stepMonth(1)}
                className="p-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-300"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Weekdays */}
            <div className="grid grid-cols-7 gap-1 mb-1">
              {DAYS_MON_SUN.map((d) => (
                <div key={d} className="text-center font-mono text-[10px] text-zinc-500">
                  {d}
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 gap-1">
              {cells.map((c) => {
                const isSelected = c.dateStr === parsed;
                const isToday = c.dateStr === todayStr;
                return (
                  <button
                    key={c.dateStr}
                    type="button"
                    onClick={() => {
                      onChange(c.dateStr);
                      setOpen(false);
                    }}
                    className={`h-7 rounded-[3px] font-mono text-[11px] tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-[#10B981] text-zinc-950 font-bold'
                        : isToday
                        ? 'bg-[#121215] border border-[#10B981] text-[#10B981]'
                        : c.inMonth
                        ? 'bg-[#121215] hover:bg-[#18181B] text-zinc-200'
                        : 'bg-transparent text-zinc-600 hover:bg-[#121215]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            {/* Footer */}
            <div className="mt-2.5 pt-2 border-t border-[#27272A] flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  onChange(todayStr);
                  setOpen(false);
                }}
                className="font-mono text-[10px] text-[#10B981] hover:underline"
              >
                СЕГОДНЯ
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="font-mono text-[10px] text-zinc-500 hover:text-zinc-300"
              >
                ЗАКРЫТЬ
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

interface DarkMonthPickerProps {
  value: string; // YYYY-MM
  onChange: (month: string) => void;
  align?: 'left' | 'right';
}

export const DarkMonthPicker: React.FC<DarkMonthPickerProps> = ({
  value,
  onChange,
  align = 'right',
}) => {
  const { open, setOpen, triggerRef, popoverRef, coords } = useFloatingPopover(230, 210, align);
  const safeVal = /^\d{4}-\d{2}$/.test(value) ? value : getTodayStr().slice(0, 7);
  const curY = Number(safeVal.slice(0, 4));
  const curM = Number(safeVal.slice(5, 7)) - 1;
  const [viewYear, setViewYear] = useState(curY);

  useEffect(() => {
    setViewYear(curY);
  }, [curY]);

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] px-2.5 py-1 font-mono text-xs text-zinc-100 transition-colors"
      >
        <span>
          {MONTHS_RU_FULL[(curM + 12) % 12]} {curY}
        </span>
        <Calendar className="w-3.5 h-3.5 text-zinc-400" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ position: 'fixed', top: coords.top, left: coords.left, zIndex: 9999 }}
            className="w-[230px] bg-[#09090B] border border-[#27272A] rounded-[6px] p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-2.5">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                className="p-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-300"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-xs font-bold text-zinc-100 tabular-nums">
                {viewYear}
              </span>
              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                className="p-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-300"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {MONTHS_RU.map((lbl, idx) => {
                const mStr = `${viewYear}-${pad2(idx + 1)}`;
                const isSelected = mStr === safeVal;
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => {
                      onChange(mStr);
                      setOpen(false);
                    }}
                    className={`py-1.5 rounded-[3px] font-mono text-[11px] transition-colors ${
                      isSelected
                        ? 'bg-[#10B981] text-zinc-950 font-bold'
                        : 'bg-[#121215] hover:bg-[#18181B] text-zinc-300 border border-[#27272A]/60'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
