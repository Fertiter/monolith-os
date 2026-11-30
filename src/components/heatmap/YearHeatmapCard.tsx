import React, { useMemo } from 'react';
import type { DaySummary, RollingHeatmapData } from '../../types';
import { MONTHS_RU, getTodayStr } from '../../utils/dates';
import { DarkDatePicker } from '../common/DarkPickers';

interface YearHeatmapCardProps {
  data: RollingHeatmapData;
  onChangeStartDate: (newStartDate: string) => void;
  onHoverDay: (day: DaySummary | null, rect?: DOMRect) => void;
  onSelectDay: (day: DaySummary) => void;
}

interface GridCell {
  key: string;
  day: DaySummary | null;
}

export const YearHeatmapCard: React.FC<YearHeatmapCardProps> = ({
  data,
  onChangeStartDate,
  onHoverDay,
  onSelectDay,
}) => {
  const { columns, monthLabelByCol } = useMemo(() => {
    if (data.days.length === 0) {
      return { columns: [] as GridCell[][], monthLabelByCol: new Map<number, string>() };
    }

    const [sy, sm, sd] = data.startDate.split('-').map(Number);
    const firstDate = new Date(sy, sm - 1, sd);
    const startOffset = (firstDate.getDay() + 6) % 7; // Mon=0 .. Sun=6

    const totalSlots = startOffset + data.days.length;
    const totalWeeks = Math.ceil(totalSlots / 7);

    const cols: GridCell[][] = Array.from({ length: totalWeeks }, () => []);
    const labelMap = new Map<number, string>();

    for (let i = 0; i < totalWeeks * 7; i++) {
      const colIdx = Math.floor(i / 7);
      const dayIdx = i - startOffset;
      if (dayIdx < 0 || dayIdx >= data.days.length) {
        cols[colIdx].push({ key: `pad-${i}`, day: null });
      } else {
        const day = data.days[dayIdx];
        cols[colIdx].push({ key: day.date, day });
        const monthNum = Number(day.date.slice(5, 7)) - 1;
        const dayOfMonth = Number(day.date.slice(8, 10));
        if ((dayIdx === 0 || dayOfMonth === 1) && !labelMap.has(colIdx)) {
          labelMap.set(colIdx, MONTHS_RU[monthNum]);
        }
      }
    }

    return { columns: cols, monthLabelByCol: labelMap };
  }, [data]);

  const ratePct =
    data.trackedDays > 0 ? Math.round((data.idealDays / data.trackedDays) * 100) : 0;

  const today = new Date();
  const rolling365Start = (() => {
    const d = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate() + 1);
    return getTodayStr(d);
  })();
  const currentYear = today.getFullYear();

  return (
    <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-5">
      {/* Header row with rolling 1-year range selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-zinc-100 leading-none font-mono tabular-nums">
              {data.startDate} — {data.endDate}
            </h2>
            <div className="font-mono text-[11px] text-zinc-500 tabular-nums mt-1">
              ГОДОВОЕ ОКНО ({data.totalDaysInRange} ДН.) · ЭФФ. {ratePct}% · СЕРИЯ {data.currentStreak}Д · РЕКОРД {data.longestStreak}Д
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pl-1">
            <label className="font-mono text-[10px] text-zinc-500">ОТ ДАТЫ:</label>
            <DarkDatePicker
              value={data.startDate}
              onChange={(d) => onChangeStartDate(d)}
            />
            <button
              type="button"
              onClick={() => onChangeStartDate(rolling365Start)}
              className={`px-2 py-1 rounded-[3px] border font-mono text-[10px] transition-colors ${
                data.startDate === rolling365Start
                  ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                  : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              365 ДН. ДО СЕГОДНЯ
            </button>
            {[currentYear, currentYear - 1, currentYear - 2].map((yr) => {
              const yrStart = `${yr}-01-01`;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => onChangeStartDate(yrStart)}
                  className={`px-2 py-1 rounded-[3px] border font-mono text-[10px] tabular-nums transition-colors ${
                    data.startDate === yrStart
                      ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                      : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {yr}
                </button>
              );
            })}
          </div>
        </div>

        <div className="font-mono text-lg font-medium text-zinc-200 tabular-nums">
          {data.idealDays}/{data.totalDaysInRange} ДНЕЙ
        </div>
      </div>

      {/* Month labels + 53-week x 7-day grid */}
      <div className="w-full overflow-x-auto pb-1">
        <div className="min-w-[680px]">
          <div
            className="grid gap-[3px] mb-1.5"
            style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
          >
            {columns.map((_, colIdx) => {
              const label = monthLabelByCol.get(colIdx);
              return (
                <div
                  key={`m-${colIdx}`}
                  className="font-mono text-[10px] text-zinc-500 leading-none whitespace-nowrap overflow-visible"
                >
                  {label || ''}
                </div>
              );
            })}
          </div>

          <div
            className="grid gap-[3px]"
            style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
          >
            {columns.map((col, colIdx) => (
              <div key={`c-${colIdx}`} className="flex flex-col gap-[3px]">
                {col.map((cell) => {
                  if (!cell.day) {
                    return <div key={cell.key} className="w-full aspect-square" />;
                  }
                  const d = cell.day;
                  let bgClass = 'bg-[#18181B] border border-[#27272A]/60';
                  if (d.status === 'IDEAL') {
                    bgClass = 'bg-[#10B981] border border-[#10B981]/50';
                  } else if (d.status === 'FAILED') {
                    bgClass = 'bg-[#EF4444] border border-[#EF4444]/50';
                  }
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => onSelectDay(d)}
                      onMouseEnter={(e) => onHoverDay(d, e.currentTarget.getBoundingClientRect())}
                      onMouseLeave={() => onHoverDay(null)}
                      className={`w-full aspect-square rounded-[2px] ${bgClass} hover:ring-1 hover:ring-zinc-100 transition-transform focus:outline-none`}
                      aria-label={d.date}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer legend */}
      <div className="mt-3.5 pt-2.5 border-t border-[#27272A]/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 font-mono text-[11px] text-zinc-400">
          <span className="text-zinc-500">Дни:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#EF4444] inline-block" />
            Провал
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#10B981] inline-block" />
            Идеально
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#18181B] border border-[#27272A] inline-block" />
            Нет данных
          </span>
        </div>
        <div className="font-mono text-[10px] text-zinc-500">
          ИДЕАЛЬНО = ЗАДАЧИ ≥ 80% · 0 СРЫВОВ · РАСХОД ≤ ЛИМИТА
        </div>
      </div>
    </div>
  );
};
