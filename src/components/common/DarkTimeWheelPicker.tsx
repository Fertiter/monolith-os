import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { pad2 } from '../../utils/dates';
import { useFloatingPopover } from './floatingCoords';

interface DarkTimeWheelPickerProps {
  value: string; // "HH:MM"
  onChange: (nextHHMM: string) => void;
  minHour?: number;
  maxHour?: number;
  align?: 'left' | 'right';
}

function wrapIndex(val: number, min: number, max: number): number {
  const span = max - min + 1;
  return min + (((val - min) % span) + span) % span;
}

function parseTimeParts(value: string, minHour: number, maxHour: number): [number, number] {
  const parts = (value || '').split(':').map(Number);
  const rawH = Number.isFinite(parts[0]) ? parts[0] : minHour;
  const rawM = Number.isFinite(parts[1]) ? parts[1] : 0;
  return [
    Math.max(minHour, Math.min(maxHour, rawH)),
    Math.max(0, Math.min(59, rawM)),
  ];
}

export const DarkTimeWheelPicker: React.FC<DarkTimeWheelPickerProps> = ({
  value,
  onChange,
  minHour = 5,
  maxHour = 23,
  align = 'left',
}) => {
  const { open, setOpen, triggerRef, popoverRef, coords } = useFloatingPopover(232, 316, align);
  const hourDrumRef = useRef<HTMLDivElement>(null);
  const minDrumRef = useRef<HTMLDivElement>(null);

  const [hour, minute] = parseTimeParts(value, minHour, maxHour);

  // Keep latest callback/values in refs for non-passive native wheel & touch handlers
  const stateRef = useRef({ hour, minute, minHour, maxHour, onChange });
  stateRef.current = { hour, minute, minHour, maxHour, onChange };

  useEffect(() => {
    if (!open) return;
    const hEl = hourDrumRef.current;
    const mEl = minDrumRef.current;

    const handleHourWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.deltaY > 0 ? 1 : -1;
      const cur = stateRef.current;
      const nextH = wrapIndex(cur.hour + step, cur.minHour, cur.maxHour);
      cur.onChange(`${pad2(nextH)}:${pad2(cur.minute)}`);
    };

    const handleMinWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.shiftKey ? (e.deltaY > 0 ? 5 : -5) : e.deltaY > 0 ? 1 : -1;
      const cur = stateRef.current;
      const nextM = wrapIndex(cur.minute + delta, 0, 59);
      cur.onChange(`${pad2(cur.hour)}:${pad2(nextM)}`);
    };

    const bindTouchSwipe = (el: HTMLDivElement | null, onStep: (step: number) => void) => {
      if (!el) return () => {};
      let lastY = 0;
      let accum = 0;
      const stepPx = 22;
      const onStart = (e: TouchEvent) => {
        if (e.touches.length !== 1) return;
        lastY = e.touches[0].clientY;
        accum = 0;
      };
      const onMove = (e: TouchEvent) => {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        e.stopPropagation();
        const y = e.touches[0].clientY;
        accum += lastY - y;
        lastY = y;
        while (Math.abs(accum) >= stepPx) {
          const dir = accum > 0 ? 1 : -1;
          accum -= dir * stepPx;
          onStep(dir);
        }
      };
      el.addEventListener('touchstart', onStart, { passive: true });
      el.addEventListener('touchmove', onMove, { passive: false });
      return () => {
        el.removeEventListener('touchstart', onStart);
        el.removeEventListener('touchmove', onMove);
      };
    };

    const unbindHTouch = bindTouchSwipe(hEl, (dir) => {
      const cur = stateRef.current;
      const nextH = wrapIndex(cur.hour + dir, cur.minHour, cur.maxHour);
      cur.onChange(`${pad2(nextH)}:${pad2(cur.minute)}`);
    });
    const unbindMTouch = bindTouchSwipe(mEl, (dir) => {
      const cur = stateRef.current;
      const nextM = wrapIndex(cur.minute + dir, 0, 59);
      cur.onChange(`${pad2(cur.hour)}:${pad2(nextM)}`);
    });

    hEl?.addEventListener('wheel', handleHourWheel, { passive: false });
    mEl?.addEventListener('wheel', handleMinWheel, { passive: false });
    return () => {
      hEl?.removeEventListener('wheel', handleHourWheel);
      mEl?.removeEventListener('wheel', handleMinWheel);
      unbindHTouch();
      unbindMTouch();
    };
  }, [open]);

  const setHour = (nextH: number) => {
    const h = wrapIndex(nextH, minHour, maxHour);
    onChange(`${pad2(h)}:${pad2(minute)}`);
  };

  const setMinute = (nextM: number) => {
    const m = wrapIndex(nextM, 0, 59);
    onChange(`${pad2(hour)}:${pad2(m)}`);
  };

  const offsets = [-2, -1, 0, 1, 2];

  return (
    <div className="relative inline-block w-full">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full inline-flex items-center justify-between gap-2 bg-[#09090B] hover:bg-[#121215] border rounded-[4px] px-2.5 py-1.5 font-mono text-xs text-zinc-100 tabular-nums transition-colors ${
          open ? 'border-[#10B981]' : 'border-[#27272A]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
          <span>{pad2(hour)}:{pad2(minute)}</span>
        </span>
        <ChevronDown className="w-3 h-3 text-zinc-500" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            data-floating-time-picker="true"
            style={{ position: 'fixed', top: coords.top, left: coords.left, zIndex: 9999 }}
            className="w-[220px] bg-[#121215] border border-[#27272A] rounded-[6px] p-3 shadow-2xl space-y-2.5"
          >
            <div className="flex items-center justify-between border-b border-[#27272A] pb-1.5">
              <span className="font-mono text-[10px] text-zinc-400">КОЛЕСО: 1 Ч / 1 МИН</span>
              <span className="font-mono text-xs font-bold text-[#10B981] tabular-nums">
                {pad2(hour)}:{pad2(minute)}
              </span>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5 items-center">
              {/* Hours Drum */}
              <div className="space-y-1">
                <div className="text-center font-mono text-[9px] text-zinc-500">ЧАС</div>
                <div
                  ref={hourDrumRef}
                  className="bg-[#09090B] border border-[#27272A] rounded-[4px] py-1 flex flex-col items-center select-none cursor-ns-resize touch-none"
                >
                  <button
                    type="button"
                    onClick={() => setHour(hour - 1)}
                    className="text-zinc-500 hover:text-zinc-200 p-1.5"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  {offsets.map((off) => {
                    const val = wrapIndex(hour + off, minHour, maxHour);
                    const isCenter = off === 0;
                    return (
                      <button
                        key={`h-${off}`}
                        type="button"
                        onClick={() => setHour(val)}
                        className={`w-full py-1 font-mono tabular-nums text-center transition-colors ${
                          isCenter
                            ? 'bg-[#10B981]/15 border-y border-[#10B981]/50 text-[#10B981] text-sm font-bold'
                            : Math.abs(off) === 1
                            ? 'text-zinc-400 hover:text-zinc-100 text-xs'
                            : 'text-zinc-600 hover:text-zinc-300 text-[10px]'
                        }`}
                      >
                        {pad2(val)}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setHour(hour + 1)}
                    className="text-zinc-500 hover:text-zinc-200 p-1.5"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <span className="font-mono text-base font-bold text-zinc-500 pt-4">:</span>

              {/* Minutes Drum (1-min step) */}
              <div className="space-y-1">
                <div className="text-center font-mono text-[9px] text-zinc-500">МИН</div>
                <div
                  ref={minDrumRef}
                  className="bg-[#09090B] border border-[#27272A] rounded-[4px] py-1 flex flex-col items-center select-none cursor-ns-resize touch-none"
                >
                  <button
                    type="button"
                    onClick={() => setMinute(minute - 1)}
                    className="text-zinc-500 hover:text-zinc-200 p-1.5"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  {offsets.map((off) => {
                    const val = wrapIndex(minute + off, 0, 59);
                    const isCenter = off === 0;
                    return (
                      <button
                        key={`m-${off}`}
                        type="button"
                        onClick={() => setMinute(val)}
                        className={`w-full py-1 font-mono tabular-nums text-center transition-colors ${
                          isCenter
                            ? 'bg-[#10B981]/15 border-y border-[#10B981]/50 text-[#10B981] text-sm font-bold'
                            : Math.abs(off) === 1
                            ? 'text-zinc-400 hover:text-zinc-100 text-xs'
                            : 'text-zinc-600 hover:text-zinc-300 text-[10px]'
                        }`}
                      >
                        {pad2(val)}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setMinute(minute + 1)}
                    className="text-zinc-500 hover:text-zinc-200 p-1.5"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Quick minute jumps + Ready button */}
            <div className="grid grid-cols-5 gap-1 font-mono text-[10px]">
              {[0, 15, 30, 45].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setMinute(q)}
                  className={`py-1 rounded-[2px] border tabular-nums ${
                    minute === q
                      ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                      : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  :{pad2(q)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="py-1 rounded-[2px] bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-bold"
              >
                OK
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
