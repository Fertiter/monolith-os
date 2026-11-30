import React, { useState } from 'react';
import { Target } from 'lucide-react';
import type {
  DaySummary,
  MonthlyTaskMatrix,
  RollingHeatmapData,
  SavingsAndDreamsSummary,
} from '../../types';
import { YearHeatmapCard } from './YearHeatmapCard';
import { MonthlyTaskMatrixCard } from './MonthlyTaskMatrixCard';
import { formatMoney } from '../../utils/format';

interface DisciplineHeatmapViewProps {
  heatmapData: RollingHeatmapData;
  monthlyMatrix: MonthlyTaskMatrix;
  dreamsSummary: SavingsAndDreamsSummary;
  currency: string;
  onChangeStartDate: (startDate: string) => void;
  onChangeMatrixMonth: (month: string) => void;
  onToggleMatrixCell: (habitId: number, date: string) => Promise<void>;
  onAddMatrixTask: (name: string) => Promise<void>;
  onDeleteMatrixTask: (habitId: number) => Promise<void>;
  onInspectDate: (date: string) => void;
  onOpenDreams: () => void;
}

export const DisciplineHeatmapView: React.FC<DisciplineHeatmapViewProps> = ({
  heatmapData,
  monthlyMatrix,
  dreamsSummary,
  currency,
  onChangeStartDate,
  onChangeMatrixMonth,
  onToggleMatrixCell,
  onAddMatrixTask,
  onDeleteMatrixTask,
  onInspectDate,
  onOpenDreams,
}) => {
  const [hovered, setHovered] = useState<{ day: DaySummary; rect: DOMRect } | null>(null);

  const pct =
    heatmapData.trackedDays > 0
      ? Math.round((heatmapData.idealDays / heatmapData.trackedDays) * 100)
      : 0;

  const handleHoverDay = (day: DaySummary | null, rect?: DOMRect) => {
    if (!day || !rect) {
      setHovered(null);
      return;
    }
    setHovered({ day, rect });
  };

  return (
    <div className="space-y-4">
      {/* Top 4 KPI summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] tracking-wider text-zinc-500 mb-1">
            ИДЕАЛЬНЫЕ ДНИ (1 ГОД)
          </div>
          <div className="font-mono text-2xl font-bold text-[#10B981] tabular-nums">
            {heatmapData.idealDays}
            <span className="text-sm text-zinc-500 font-normal">
              {' '}
              / {heatmapData.trackedDays}
            </span>
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1 tabular-nums">
            ЭФФЕКТИВНОСТЬ: {pct}%
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] tracking-wider text-zinc-500 mb-1">
            ПРОВАЛЕННЫЕ ДНИ
          </div>
          <div className="font-mono text-2xl font-bold text-[#EF4444] tabular-nums">
            {heatmapData.failedDays}
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1">
            ЗА ВЫБРАННЫЙ ГОД
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] tracking-wider text-zinc-500 mb-1">
            ТЕКУЩАЯ / ЛУЧШАЯ СЕРИЯ
          </div>
          <div className="font-mono text-2xl font-bold text-zinc-100 tabular-nums">
            {heatmapData.currentStreak}Д
            <span className="text-sm text-zinc-500 font-normal">
              {' '}
              / {heatmapData.longestStreak}Д
            </span>
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1">
            БЕЗ СРЫВОВ И ПРОСРОЧЕК
          </div>
        </div>

        {/* Active Dream Motivation Snapshot */}
        <button
          type="button"
          onClick={onOpenDreams}
          className="bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] p-4 text-left transition-colors"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] tracking-wider text-[#10B981]">
              МЕЧТА / НАКОПЛЕНИЯ
            </span>
            <Target className="w-3.5 h-3.5 text-[#10B981]" />
          </div>
          {dreamsSummary.primaryDream ? (
            <>
              <div className="text-xs font-semibold text-zinc-100 truncate">
                {dreamsSummary.primaryDream.title}
              </div>
              <div className="font-mono text-xs text-zinc-300 tabular-nums mt-1">
                {formatMoney(dreamsSummary.savingsTotal, currency)}{' '}
                <span className="text-zinc-500">
                  / {formatMoney(dreamsSummary.primaryDream.target_amount, currency)} (
                  {dreamsSummary.primaryProgressPct}%)
                </span>
              </div>
              <div className="h-1 bg-[#18181B] rounded-[1px] overflow-hidden mt-1.5">
                <div
                  className="h-full bg-[#10B981]"
                  style={{ width: `${dreamsSummary.primaryProgressPct}%` }}
                />
              </div>
            </>
          ) : (
            <div className="font-mono text-xs text-zinc-500 mt-2">+ ДОБАВИТЬ МЕЧТУ</div>
          )}
        </button>
      </div>

      {/* Single 1-Year Rolling Contribution Heatmap */}
      <YearHeatmapCard
        data={heatmapData}
        onChangeStartDate={onChangeStartDate}
        onHoverDay={handleHoverDay}
        onSelectDay={(d) => onInspectDate(d.date)}
      />

      {/* Monthly Cell-by-Cell Task Tracker */}
      <MonthlyTaskMatrixCard
        matrix={monthlyMatrix}
        onChangeMonth={onChangeMatrixMonth}
        onToggleCell={onToggleMatrixCell}
        onAddTask={onAddMatrixTask}
        onDeleteTask={onDeleteMatrixTask}
      />

      {/* Hover Tooltip */}
      {hovered && (
        <div
          className="fixed z-50 pointer-events-none bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2.5 shadow-2xl min-w-[240px]"
          style={{
            left: Math.min(window.innerWidth - 265, Math.max(12, hovered.rect.left - 80)),
            top:
              hovered.rect.top > 150
                ? hovered.rect.top - 122
                : hovered.rect.bottom + 8,
          }}
        >
          <div className="flex items-center justify-between gap-4 border-b border-[#27272A] pb-1.5 mb-1.5">
            <span className="font-mono text-xs font-semibold text-zinc-100 tabular-nums">
              {hovered.day.date}
            </span>
            <span
              className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] ${
                hovered.day.status === 'IDEAL'
                  ? 'bg-[#10B981]/15 text-[#10B981]'
                  : hovered.day.status === 'FAILED'
                  ? 'bg-[#EF4444]/15 text-[#EF4444]'
                  : 'bg-[#18181B] text-zinc-500'
              }`}
            >
              {hovered.day.status === 'IDEAL'
                ? 'ИДЕАЛЬНО'
                : hovered.day.status === 'FAILED'
                ? 'ПРОВАЛ'
                : 'НЕТ ДАННЫХ'}
            </span>
          </div>
          <div className="space-y-1 font-mono text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-zinc-500">ЗАДАЧИ:</span>
              <span className="text-zinc-200">
                {hovered.day.taskCompletionPct}% ({hovered.day.doneTasks}/{hovered.day.totalTasks})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">ПРИВЫЧКИ:</span>
              <span
                className={
                  hovered.day.relapseCount > 0 ? 'text-[#EF4444]' : 'text-[#10B981]'
                }
              >
                {hovered.day.relapseCount > 0
                  ? `СРЫВ x${hovered.day.relapseCount}`
                  : `ЧИСТО (${hovered.day.positiveDone}/${hovered.day.positiveTotal})`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">РАСХОД:</span>
              <span
                className={
                  hovered.day.totalExpense > hovered.day.dailyLimit
                    ? 'text-[#EF4444]'
                    : 'text-zinc-200'
                }
              >
                {formatMoney(hovered.day.totalExpense, currency)} /{' '}
                {formatMoney(hovered.day.dailyLimit, currency)}
              </span>
            </div>
            {hovered.day.failReasons.length > 0 && (
              <div className="pt-1 border-t border-[#27272A]/70 text-[10px] text-[#EF4444]">
                {hovered.day.failReasons.join(' · ')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
