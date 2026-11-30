import React, { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Layers,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  Habit,
  HabitType,
  Relapse,
  RelapseTrigger,
  TimeOfDay,
  VulnerabilityMatrix,
} from '../../types';
import { addDaysStr, formatCleanDuration, getTodayStr } from '../../utils/dates';
import { VulnerabilityHeatmap } from './VulnerabilityHeatmap';
import { RelapseModal } from './RelapseModal';
import { DarkDatePicker } from '../common/DarkPickers';
import { HabitPlanBuilder } from './HabitPlanBuilder';

interface HabitsViewProps {
  habits: Habit[];
  selectedDate: string;
  onChangeDate: (date: string) => void;
  relapses: Relapse[];
  matrix: VulnerabilityMatrix;
  nowMs: number;
  onRefresh: () => Promise<void>;
}

const MILESTONES_DAYS = [3, 7, 21, 90, 180];

export const HabitsView: React.FC<HabitsViewProps> = ({
  habits,
  selectedDate,
  onChangeDate,
  relapses,
  matrix,
  nowMs,
  onRefresh,
}) => {
  const todayStr = getTodayStr(new Date(nowMs));
  const [planToggleOverride, setPlanToggleOverride] = useState<boolean | null>(null);
  const [modalState, setModalState] = useState<{
    habit: Habit;
    mode: 'RELAPSE' | 'URGE';
  } | null>(null);

  const [editingHabitId, setEditingHabitId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editCounter, setEditCounter] = useState('');

  const positiveHabits = habits.filter((h) => h.type === 'POSITIVE');
  const negativeHabits = habits.filter((h) => h.type === 'NEGATIVE');
  const showPlanBuilder = planToggleOverride !== null ? planToggleOverride : habits.length === 0;

  const totalUrgeDefeats = negativeHabits.reduce(
    (acc, h) => acc + (h.urge_defeats_count || 0),
    0
  );
  const mostVulnerableHabit = negativeHabits
    .filter((h) => (h.relapse_count_30d || 0) > 0)
    .slice()
    .sort((a, b) => (b.relapse_count_30d || 0) - (a.relapse_count_30d || 0))[0];

  const handleTogglePositive = async (habitId: number) => {
    await window.monolith.togglePositiveHabit(habitId, selectedDate);
    await onRefresh();
  };

  const handleAddBatchHabits = async (
    items: Array<{ name: string; type: HabitType; counter_action?: string }>
  ) => {
    await window.monolith.createHabitsBatch(items);
    await onRefresh();
  };

  const handleConfirmRelapse = async (input: {
    habit_id: number;
    trigger: RelapseTrigger;
    time_of_day: TimeOfDay;
    used_counter_action: boolean;
  }) => {
    await window.monolith.logRelapse(input);
    await onRefresh();
  };

  const handleDefeatUrge = async (habitId: number, note: string) => {
    await window.monolith.logUrgeDefeat(habitId, note);
    await onRefresh();
  };

  const startEdit = (h: Habit) => {
    setEditingHabitId(h.id);
    setEditName(h.name);
    setEditCounter(h.counter_action || '');
  };

  const saveEdit = async (h: Habit) => {
    await window.monolith.updateHabit(h.id, {
      name: editName,
      counter_action: h.type === 'NEGATIVE' ? editCounter : '',
    });
    setEditingHabitId(null);
    await onRefresh();
  };

  const handleDeleteHabit = async (id: number) => {
    await window.monolith.deleteHabit(id);
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3.5">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">
            ВЫПОЛНЕНИЕ ЗА {selectedDate}
          </div>
          <div className="font-mono text-xl font-bold text-[#10B981] tabular-nums">
            {positiveHabits.filter((h) => h.completed_today).length}/{positiveHabits.length}
          </div>
        </div>
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3.5">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">ОТБИТО ПОЗЫВОВ (ВОЛЯ)</div>
          <div className="font-mono text-xl font-bold text-[#10B981] tabular-nums">
            {totalUrgeDefeats}
          </div>
        </div>
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3.5">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">ПИК УЯЗВИМОСТИ</div>
          <div className="font-mono text-xl font-bold text-[#EF4444] tabular-nums">
            {matrix.peakWindow === 'NO DATA' ? 'НЕТ ДАННЫХ' : matrix.peakWindow}
          </div>
        </div>
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3.5">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">ГЛАВНАЯ УГРОЗА (30Д)</div>
          <div className="text-xs font-semibold text-zinc-200 truncate mt-1">
            {mostVulnerableHabit
              ? `${mostVulnerableHabit.name} (${mostVulnerableHabit.relapse_count_30d || 0} срыв.)`
              : 'НЕТ ДАННЫХ'}
          </div>
        </div>
      </div>

      {/* Date Selector & Plan Builder Trigger */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-zinc-400">
            ОТМЕТКА ПРИВЫЧЕК НА ДАТУ:
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeDate(addDaysStr(selectedDate, -1))}
              className="p-1.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-300"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <DarkDatePicker value={selectedDate} onChange={onChangeDate} align="left" />
            <button
              type="button"
              onClick={() => onChangeDate(addDaysStr(selectedDate, 1))}
              className="p-1.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-300"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {selectedDate !== todayStr && (
              <button
                type="button"
                onClick={() => onChangeDate(todayStr)}
                className="px-2.5 py-1 bg-[#09090B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-[#10B981]"
              >
                СЕГОДНЯ
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPlanToggleOverride(!showPlanBuilder)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] border font-mono text-xs font-bold transition-colors ${
            showPlanBuilder
              ? 'bg-[#18181B] border-zinc-500 text-zinc-200'
              : 'bg-[#10B981] hover:bg-[#059669] border-[#10B981] text-zinc-950'
          }`}
        >
          {showPlanBuilder ? <Layers className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {showPlanBuilder ? 'СКРЫТЬ ПЛАН ПРИВЫЧЕК' : 'ПЛАН / ДОБАВИТЬ ПРИВЫЧКУ'}
        </button>
      </div>

      {showPlanBuilder && (
        <HabitPlanBuilder
          existingHabits={habits}
          onAddBatch={handleAddBatchHabits}
          onKeepOpen={() => setPlanToggleOverride(true)}
          onClose={() => setPlanToggleOverride(false)}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        {/* POSITIVE BLOCK */}
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#27272A] pb-2.5">
            <div>
              <h2 className="font-mono text-xs font-semibold tracking-wider text-[#10B981]">
                СОЗИДАТЕЛЬНЫЕ ПРИВЫЧКИ (POSITIVE)
              </h2>
              <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
                30-ДНЕВНАЯ ШКАЛА И СЕРИИ ВЫПОЛНЕНИЯ
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {positiveHabits.length === 0 ? (
              <div className="py-8 text-center font-mono text-xs text-zinc-600">
                НЕТ СОЗИДАТЕЛЬНЫХ ПРИВЫЧЕК — ВЫБЕРИТЕ ИЗ ПЛАНА ВЫШЕ
              </div>
            ) : (
              positiveHabits.map((h) => {
              const isEditing = editingHabitId === h.id;
              return (
                <div
                  key={h.id}
                  className="bg-[#09090B] border border-[#27272A] rounded-[4px] p-3 space-y-2.5"
                >
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="flex-1 bg-[#121215] border border-[#27272A] rounded-[3px] px-2.5 py-1 text-xs text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => saveEdit(h)}
                        className="px-2.5 py-1 bg-[#10B981] text-zinc-950 font-mono text-[10px] font-bold rounded-[3px]"
                      >
                        ОК
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingHabitId(null)}
                        className="px-2 py-1 bg-[#18181B] text-zinc-400 font-mono text-[10px] rounded-[3px]"
                      >
                        ОТМЕНА
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleTogglePositive(h.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <span
                          className={`w-5 h-5 rounded-[3px] border flex items-center justify-center shrink-0 transition-colors ${
                            h.completed_today
                              ? 'bg-[#10B981] border-[#10B981] text-zinc-950'
                              : 'bg-[#121215] border-[#27272A] text-transparent hover:border-zinc-500'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        </span>
                        <span
                          className={`text-sm font-medium truncate ${
                            h.completed_today ? 'text-zinc-100' : 'text-zinc-300'
                          }`}
                        >
                          {h.name}
                        </span>
                      </button>

                      <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] tabular-nums">
                        <span className="px-1.5 py-0.5 bg-[#121215] border border-[#27272A] rounded-[2px] text-[#10B981]">
                          {h.streak_days || 0}Д
                        </span>
                        <span className="text-zinc-500" title="Лучшая серия">
                          РЕК:{h.best_streak_days || 0}Д
                        </span>
                        <span className="text-zinc-300 w-9 text-right">
                          {h.month_rate || 0}%
                        </span>
                        <button
                          type="button"
                          onClick={() => startEdit(h)}
                          className="text-zinc-500 hover:text-zinc-200"
                          title="Редактировать"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHabit(h.id)}
                          className="text-zinc-600 hover:text-[#EF4444]"
                          title="Удалить привычку"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {h.recent_days && (
                    <div className="flex items-center gap-[2px] pl-8">
                      {h.recent_days.map((rd) => (
                        <div
                          key={rd.date}
                          title={`${rd.date}: ${rd.completed ? 'ВЫПОЛНЕНО' : 'ПРОПУСК'}`}
                          className={`flex-1 h-2 rounded-[1px] ${
                            rd.completed ? 'bg-[#10B981]' : 'bg-[#18181B]'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })
            )}
          </div>
        </div>

        {/* NEGATIVE BLOCK */}
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#27272A] pb-2.5">
            <div>
              <h2 className="font-mono text-xs font-semibold tracking-wider text-[#EF4444]">
                ДЕСТРУКТИВНЫЕ ПРИВЫЧКИ (ИСКОРЕНЕНИЕ)
              </h2>
              <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
                РУБЕЖИ: 3Д → 7Д → 21Д → 90Д → 180Д
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {negativeHabits.length === 0 ? (
              <div className="py-8 text-center font-mono text-xs text-zinc-600">
                НЕТ ДЕСТРУКТИВНЫХ ПРИВЫЧЕК — ВЫБЕРИТЕ ИЗ ПЛАНА ВЫШЕ
              </div>
            ) : (
              negativeHabits.map((h) => {
              const clean = formatCleanDuration(h.clean_since, nowMs);
              const bestDays = Math.floor((h.best_clean_seconds || 0) / 86400);
              const nextMilestone =
                MILESTONES_DAYS.find((m) => clean.days < m) || 180;
              const prevMilestone =
                [...MILESTONES_DAYS].reverse().find((m) => clean.days >= m) || 0;
              const segPct =
                clean.days >= 180
                  ? 100
                  : Math.min(
                      100,
                      Math.round(
                        ((clean.days - prevMilestone) /
                          Math.max(1, nextMilestone - prevMilestone)) *
                          100
                      )
                    );
              const isEditing = editingHabitId === h.id;

              return (
                <div
                  key={h.id}
                  className="bg-[#09090B] border border-[#27272A] rounded-[4px] p-3.5 space-y-2.5"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full bg-[#121215] border border-[#27272A] rounded-[3px] px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                      <input
                        type="text"
                        value={editCounter}
                        onChange={(e) => setEditCounter(e.target.value)}
                        placeholder="Контр-действие при позыве..."
                        className="w-full bg-[#121215] border border-[#27272A] rounded-[3px] px-2.5 py-1.5 text-xs text-zinc-100"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingHabitId(null)}
                          className="px-2.5 py-1 bg-[#18181B] text-zinc-400 font-mono text-[10px] rounded-[3px]"
                        >
                          ОТМЕНА
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(h)}
                          className="px-3 py-1 bg-[#10B981] text-zinc-950 font-mono text-[10px] font-bold rounded-[3px]"
                        >
                          СОХРАНИТЬ
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-100 truncate">
                            {h.name}
                          </div>
                          <div className="font-mono text-base font-bold text-[#10B981] tabular-nums mt-0.5">
                            ЧИСТОЕ ВРЕМЯ: {clean.label}
                          </div>
                          <div className="font-mono text-[10px] text-zinc-500 tabular-nums mt-0.5">
                            РЕКОРД: {Math.max(bestDays, clean.days)}Д · ОТБИТО ПОЗЫВОВ: {h.urge_defeats_count || 0} · СРЫВОВ: {h.relapse_count_30d || 0} (30Д) / {h.relapse_count_total || 0}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setModalState({ habit: h, mode: 'URGE' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#10B981]/15 hover:bg-[#10B981] text-[#10B981] hover:text-zinc-950 border border-[#10B981]/50 font-mono text-[10px] font-bold rounded-[3px] transition-colors"
                            title="Открыть контр-действие и отбить позыв"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            ПОЗЫВ
                          </button>
                          <button
                            type="button"
                            onClick={() => setModalState({ habit: h, mode: 'RELAPSE' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#EF4444]/15 hover:bg-[#EF4444] text-[#EF4444] hover:text-zinc-950 border border-[#EF4444]/50 font-mono text-[10px] font-bold rounded-[3px] transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            СРЫВ
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(h)}
                            className="p-1 text-zinc-500 hover:text-zinc-200"
                            title="Изменить контр-действие"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHabit(h.id)}
                            className="p-1 text-zinc-600 hover:text-[#EF4444]"
                            title="Удалить привычку"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-[#18181B] rounded-[1px] overflow-hidden">
                          <div
                            className="h-full bg-[#10B981]"
                            style={{ width: `${segPct}%` }}
                          />
                        </div>
                        <div className="flex items-center gap-1 font-mono text-[10px] tabular-nums">
                          {MILESTONES_DAYS.map((m) => (
                            <span
                              key={m}
                              className={`px-1.5 py-0.5 rounded-[2px] border ${
                                clean.days >= m
                                  ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                                  : 'bg-[#121215] border-[#27272A] text-zinc-500'
                              }`}
                            >
                              {m}Д
                            </span>
                          ))}
                        </div>
                      </div>

                      {h.counter_action && (
                        <div className="font-mono text-[10px] text-zinc-500 truncate">
                          КОНТР-ДЕЙСТВИЕ: <span className="text-zinc-300">{h.counter_action}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
            )}
          </div>
        </div>
      </div>

      <VulnerabilityHeatmap matrix={matrix} />

      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4">
        <div className="font-mono text-xs font-semibold tracking-wider text-zinc-300 mb-3">
          ЖУРНАЛ ПОСЛЕДНИХ СРЫВОВ
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#27272A] font-mono text-[10px] text-zinc-500">
                <th className="py-2 pr-3">ДАТА И ЧАС</th>
                <th className="py-2 pr-3">ПРИВЫЧКА</th>
                <th className="py-2 pr-3">ТРИГГЕР</th>
                <th className="py-2 pr-3">ВРЕМЯ СУТОК</th>
                <th className="py-2 text-right">ПОТЕРЯННАЯ СЕРИЯ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272A]/60 text-xs">
              {relapses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center font-mono text-xs text-zinc-600">
                    СРЫВЫ НЕ ЗАФИКСИРОВАНЫ
                  </td>
                </tr>
              ) : (
                relapses.slice(0, 10).map((r) => {
                  const lostDays = Math.floor(r.previous_clean_seconds / 86400);
                  const lostHours = Math.floor((r.previous_clean_seconds % 86400) / 3600);
                  return (
                    <tr key={r.id} className="hover:bg-[#18181B]/40">
                      <td className="py-2 pr-3 font-mono text-zinc-400 tabular-nums">
                        {r.date} {String(r.hour_of_day).padStart(2, '0')}:00
                      </td>
                      <td className="py-2 pr-3 text-zinc-200">{r.habit_name}</td>
                      <td className="py-2 pr-3">
                        <span className="px-1.5 py-0.5 bg-[#EF4444]/15 text-[#EF4444] font-mono text-[10px] rounded-[2px]">
                          {r.trigger}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-zinc-300">{r.time_of_day}</td>
                      <td className="py-2 text-right font-mono text-zinc-400 tabular-nums">
                        {lostDays}Д {lostHours}Ч
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <RelapseModal
        habit={modalState?.habit || null}
        initialMode={modalState?.mode || 'RELAPSE'}
        onClose={() => setModalState(null)}
        onDefeatUrge={handleDefeatUrge}
        onConfirmRelapse={handleConfirmRelapse}
      />
    </div>
  );
};
