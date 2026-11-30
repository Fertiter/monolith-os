import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import type { MonthlyTaskMatrix } from '../../types';
import { DAYS_MON_SUN, getTodayStr, pad2 } from '../../utils/dates';
import { DarkMonthPicker } from '../common/DarkPickers';

interface MonthlyTaskMatrixCardProps {
  matrix: MonthlyTaskMatrix;
  onChangeMonth: (month: string) => void;
  onToggleCell: (habitId: number, date: string) => Promise<void>;
  onAddTask: (name: string) => Promise<void>;
  onDeleteTask: (habitId: number) => Promise<void>;
}

export const MonthlyTaskMatrixCard: React.FC<MonthlyTaskMatrixCardProps> = ({
  matrix,
  onChangeMonth,
  onToggleCell,
  onAddTask,
  onDeleteTask,
}) => {
  const [newTaskName, setNewTaskName] = useState('');
  const [adding, setAdding] = useState(false);
  const todayStr = getTodayStr();

  const [yrStr, moStr] = matrix.month.split('-');
  const yr = Number(yrStr);
  const mo = Number(moStr); // 1..12

  const stepMonth = (delta: number) => {
    const dt = new Date(yr, mo - 1 + delta, 1);
    onChangeMonth(`${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskName.trim() || adding) return;
    setAdding(true);
    try {
      await onAddTask(newTaskName.trim());
      setNewTaskName('');
    } finally {
      setAdding(false);
    }
  };

  const overallRate = (() => {
    const totalTrackable = matrix.rows.reduce((a, r) => a + r.trackableDays, 0);
    const totalDone = matrix.rows.reduce((a, r) => a + r.doneCount, 0);
    return totalTrackable > 0 ? Math.round((totalDone / totalTrackable) * 100) : 0;
  })();

  return (
    <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-5 space-y-4">
      {/* Header + Month Selector + Quick Add */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-mono text-xs font-semibold tracking-wider text-zinc-100">
            МАТРИЦА ЕЖЕДНЕВНЫХ ЗАДАЧ ЗА МЕСЯЦ
          </h3>
          <p className="font-mono text-[10px] text-zinc-500 mt-0.5 tabular-nums">
            ЗАДАЧ В ТРЕКЕРЕ: {matrix.rows.length} · ВЫПОЛНЕНИЕ ЗА МЕСЯЦ: {overallRate}% · КЛИК ПО ЯЧЕЙКЕ ОТМЕЧАЕТ ДЕНЬ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            className="p-1.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-300"
            title="Предыдущий месяц"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <DarkMonthPicker
            value={matrix.month}
            onChange={(m) => onChangeMonth(m)}
            align="right"
          />

          <button
            type="button"
            onClick={() => stepMonth(1)}
            className="p-1.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-300"
            title="Следующий месяц"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Add new tracked daily task */}
      <form onSubmit={handleAdd} className="flex items-center gap-2">
        <input
          type="text"
          value={newTaskName}
          onChange={(e) => setNewTaskName(e.target.value)}
          placeholder="Добавить регулярную задачу в месячную сетку..."
          className="flex-1 bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px] shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          ДОБАВИТЬ
        </button>
      </form>

      {/* Monthly Grid Table */}
      <div className="overflow-x-auto pb-1">
        <table className="w-full border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-[#27272A]">
              <th className="py-2 pr-3 text-left font-mono text-[10px] text-zinc-500 min-w-[210px] sticky left-0 bg-[#121215] z-10">
                ЗАДАЧА / ПРИВЫЧКА
              </th>
              {matrix.dailyTotals.map((dt) => {
                const dObj = new Date(yr, mo - 1, dt.day);
                const dowChar = DAYS_MON_SUN[(dObj.getDay() + 6) % 7][0];
                const isToday = dt.date === todayStr;
                return (
                  <th
                    key={dt.day}
                    className={`py-1 px-[2px] text-center font-mono tabular-nums ${
                      isToday ? 'text-[#10B981]' : 'text-zinc-500'
                    }`}
                  >
                    <div className="text-[8px] opacity-75">{dowChar}</div>
                    <div
                      className={`text-[10px] ${
                        isToday ? 'font-bold underline decoration-[#10B981]' : ''
                      }`}
                    >
                      {pad2(dt.day)}
                    </div>
                  </th>
                );
              })}
              <th className="py-2 pl-3 text-right font-mono text-[10px] text-zinc-500 w-16">
                СЕРИЯ
              </th>
              <th className="py-2 pl-2 text-right font-mono text-[10px] text-zinc-500 w-16">
                ИТОГ
              </th>
              <th className="py-2 pl-2 w-7" />
            </tr>
          </thead>

          <tbody className="divide-y divide-[#27272A]/60">
            {matrix.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={matrix.daysInMonth + 4}
                  className="py-8 text-center font-mono text-xs text-zinc-600"
                >
                  НЕТ ЗАДАЧ В МЕСЯЧНОЙ МАТРИЦЕ — ДОБАВЬТЕ ПЕРВУЮ СТРОКУ ВЫШЕ
                </td>
              </tr>
            ) : (
              matrix.rows.map((row) => (
                <tr key={row.habitId} className="group hover:bg-[#18181B]/35">
                  <td className="py-2 pr-3 text-xs font-medium text-zinc-200 truncate max-w-[240px] sticky left-0 bg-[#121215] group-hover:bg-[#18181B] z-10">
                    {row.name}
                  </td>

                  {row.cells.map((cell) => {
                    const isToday = cell.date === todayStr;
                    return (
                      <td key={cell.day} className="py-1.5 px-[2px] text-center">
                        <button
                          type="button"
                          disabled={cell.isFuture}
                          onClick={() => onToggleCell(row.habitId, cell.date)}
                          title={`${row.name} · ${cell.date} (${
                            cell.isFuture
                              ? 'Будущий день'
                              : cell.completed
                              ? 'Выполнено'
                              : 'Не выполнено'
                          })`}
                          className={`w-6 h-6 sm:w-[22px] sm:h-[22px] mx-auto rounded-[2px] border flex items-center justify-center transition-colors ${
                            cell.isFuture
                              ? 'bg-[#09090B] border-[#27272A]/40 opacity-40 cursor-not-allowed'
                              : cell.completed
                              ? 'bg-[#10B981] border-[#10B981] text-zinc-950 hover:bg-[#059669]'
                              : isToday
                              ? 'bg-[#18181B] border-zinc-400 hover:border-[#10B981]'
                              : 'bg-[#18181B] border-[#EF4444]/35 hover:border-[#10B981]'
                          }`}
                        >
                          {cell.completed && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                      </td>
                    );
                  })}

                  <td className="py-2 pl-3 text-right font-mono text-[11px] text-[#10B981] tabular-nums">
                    {row.streakDays}Д
                  </td>
                  <td className="py-2 pl-2 text-right font-mono text-[11px] text-zinc-300 tabular-nums">
                    {row.ratePct}%
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteTask(row.habitId)}
                      className="text-zinc-600 hover:text-[#EF4444] transition-colors"
                      title="Удалить задачу из трекера"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {/* Bottom daily summary rows */}
          <tfoot>
            <tr className="border-t border-[#27272A] bg-[#09090B]/60">
              <td className="py-2 pr-3 font-mono text-[10px] text-zinc-400 sticky left-0 bg-[#121215] z-10">
                ВЫПОЛНЕНИЕ ЗАДАЧ (%)
              </td>
              {matrix.dailyTotals.map((dt) => (
                <td
                  key={`h-${dt.day}`}
                  className={`py-2 px-[1px] text-center font-mono text-[9px] tabular-nums ${
                    dt.isFuture || dt.habitTotal === 0
                      ? 'text-zinc-700'
                      : dt.habitPct >= 75
                      ? 'text-[#10B981]'
                      : 'text-[#EF4444]'
                  }`}
                >
                  {dt.isFuture || dt.habitTotal === 0 ? '·' : dt.habitPct}
                </td>
              ))}
              <td colSpan={3} className="py-2 pl-3 text-right font-mono text-[10px] text-zinc-500">
                СРЕД. {overallRate}%
              </td>
            </tr>
            <tr className="border-t border-[#27272A]/60 bg-[#09090B]/60">
              <td className="py-2 pr-3 font-mono text-[10px] text-zinc-400 sticky left-0 bg-[#121215] z-10">
                СЛОТЫ РАСПИСАНИЯ (%)
              </td>
              {matrix.dailyTotals.map((dt) => (
                <td
                  key={`t-${dt.day}`}
                  className={`py-2 px-[1px] text-center font-mono text-[9px] tabular-nums ${
                    dt.isFuture || dt.verdict === 'NODATA'
                      ? 'text-zinc-700'
                      : dt.taskPct >= 80
                      ? 'text-[#10B981]'
                      : 'text-[#EF4444]'
                  }`}
                >
                  {dt.isFuture || dt.verdict === 'NODATA' ? '·' : dt.taskPct}
                </td>
              ))}
              <td colSpan={3} className="py-2 pl-3 text-right font-mono text-[10px] text-zinc-500">
                ПОРОГ ≥80%
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
