import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Lock,
  Pencil,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import type {
  ScheduleWorkload,
  Task,
  TaskStatus,
  WeeklyTemplateSlot,
  WorkloadMode,
} from '../../types';
import {
  addDaysStr,
  formatCountdownSeconds,
  getMondayOfWeekStr,
  getTodayStr,
  minutesToHHMM,
  pad2,
  timeToMinutes,
} from '../../utils/dates';
import { AiAutoScheduleModal } from './AiAutoScheduleModal';
import { WeeklyTemplateModal } from './WeeklyTemplateModal';
import { ScheduleWorkloadPanel } from './ScheduleWorkloadPanel';
import {
  MINIMAL_DAY_SKELETON,
  MINIMAL_SLOT_PRESETS,
  SCHEDULE_CATEGORIES,
} from './scheduleConstants';
import { DarkDatePicker } from '../common/DarkPickers';
import { DarkTimeWheelPicker } from '../common/DarkTimeWheelPicker';

interface ScheduleViewProps {
  selectedDate: string;
  onChangeDate: (d: string) => void;
  tasks: Task[];
  workload: ScheduleWorkload | null;
  workloadMode: WorkloadMode;
  onChangeWorkloadMode: (m: WorkloadMode) => void;
  weeklyTemplate: WeeklyTemplateSlot[];
  autoApplyWeeklyTemplate: boolean;
  nowMs: number;
  strictModeGlobal: boolean;
  onRefresh: () => Promise<void>;
  onEnterLockIn: (task: Task) => void;
}

const START_HOUR = 5;
const END_HOUR = 24;
const PX_PER_HOUR = 64;

const STATUS_RU: Record<TaskStatus, string> = {
  PENDING: 'ОЖИДАНИЕ',
  ACTIVE: 'АКТИВЕН',
  DONE: 'ВЫПОЛНЕНО',
  FAILED: 'ПРОВАЛ',
};

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  selectedDate,
  onChangeDate,
  tasks,
  workload,
  workloadMode,
  onChangeWorkloadMode,
  weeklyTemplate,
  autoApplyWeeklyTemplate,
  nowMs,
  strictModeGlobal,
  onRefresh,
  onEnterLockIn,
}) => {
  const todayStr = getTodayStr(new Date(nowMs));
  const isToday = selectedDate === todayStr;

  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('22:00');
  const [endTime, setEndTime] = useState('23:00');
  const [category, setCategory] = useState('ФОКУС');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [autoModalOpen, setAutoModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const [dupWeekTargetDate, setDupWeekTargetDate] = useState(() => addDaysStr(selectedDate, 7));
  const [dupDayOpen, setDupDayOpen] = useState(false);
  const [dupDayTargetDate, setDupDayTargetDate] = useState(() => addDaysStr(selectedDate, 1));
  const [dupOverwrite, setDupOverwrite] = useState(false);
  const [dupBusy, setDupBusy] = useState(false);

  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editStart, setEditStart] = useState('09:00');
  const [editEnd, setEditEnd] = useState('10:00');
  const [editCategory, setEditCategory] = useState('ФОКУС');
  const [confirmClearDay, setConfirmClearDay] = useState(false);

  useEffect(() => {
    const now = new Date(nowMs);
    const baseMin = isToday ? now.getHours() * 60 + now.getMinutes() + 5 : 7 * 60;
    const clampedStart = Math.max(5 * 60, Math.min(23 * 60, baseMin));
    const clampedEnd = Math.min(23 * 60 + 59, clampedStart + 60);
    setStartTime(minutesToHHMM(clampedStart));
    setEndTime(minutesToHHMM(clampedEnd));
    setDupWeekTargetDate(addDaysStr(selectedDate, 7));
    setDupDayTargetDate(addDaysStr(selectedDate, 1));
    setEditingTaskId(null);
    setConfirmClearDay(false);
    setErrorMsg('');
    setStatusMsg('');
  }, [selectedDate]);

  useEffect(() => {
    if (!confirmClearDay) return;
    const t = window.setTimeout(() => setConfirmClearDay(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmClearDay]);

  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    const sMin = timeToMinutes(nextStart);
    const eMin = timeToMinutes(endTime);
    if (eMin <= sMin) {
      setEndTime(minutesToHHMM(Math.min(23 * 60 + 59, sMin + 60)));
    }
  };

  const applyMinimalPreset = (preset: (typeof MINIMAL_SLOT_PRESETS)[number]) => {
    setTitle(preset.title);
    setCategory(preset.category);
    const sMin = timeToMinutes(startTime);
    setEndTime(minutesToHHMM(Math.min(23 * 60 + 59, sMin + preset.durationMin)));
    if (errorMsg) setErrorMsg('');
  };

  const handleApplyBaseDay = async () => {
    setErrorMsg('');
    const existingKeys = new Set(tasks.map((t) => `${t.start_time}-${t.end_time}-${t.title}`));
    for (const item of MINIMAL_DAY_SKELETON) {
      const key = `${item.start_time}-${item.end_time}-${item.title}`;
      if (existingKeys.has(key)) continue;
      await window.monolith.createTask({
        title: item.title,
        date: selectedDate,
        start_time: item.start_time,
        end_time: item.end_time,
        category: item.category,
        strict_locked: strictModeGlobal,
      });
    }
    await onRefresh();
  };

  const now = new Date(nowMs);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowSecOfDay = nowMinutes * 60 + now.getSeconds();
  const nowTopPx = ((nowMinutes + now.getSeconds() / 60 - START_HOUR * 60) / 60) * PX_PER_HOUR;

  const stats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'DONE').length;
    const failed = tasks.filter((t) => t.status === 'FAILED').length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, failed, pct };
  }, [tasks]);

  const stepPeriod = (dir: -1 | 1) => {
    if (workloadMode === 'DAY') {
      onChangeDate(addDaysStr(selectedDate, dir));
    } else if (workloadMode === 'WEEK') {
      onChangeDate(addDaysStr(selectedDate, dir * 7));
    } else {
      const [y, m] = selectedDate.split('-').map(Number);
      const dt = new Date(y, m - 1 + dir, 15);
      onChangeDate(getTodayStr(dt));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!title.trim()) {
      setErrorMsg('Введите название задачи');
      return;
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      setErrorMsg('Время окончания должно быть позже начала');
      return;
    }
    try {
      await window.monolith.createTask({
        title: title.trim(),
        date: selectedDate,
        start_time: startTime,
        end_time: endTime,
        category,
        strict_locked: strictModeGlobal,
      });
      setTitle('');
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка создания слота');
    }
  };

  const handleSetStatus = async (task: Task, nextStatus: TaskStatus) => {
    setErrorMsg('');
    try {
      await window.monolith.updateTask(task.id, { status: nextStatus });
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Действие заблокировано жестким режимом');
    }
  };

  const handleDelete = async (task: Task) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      await window.monolith.deleteTask(task.id);
      if (editingTaskId === task.id) setEditingTaskId(null);
      await onRefresh();
      setStatusMsg(`Удалена ячейка "${task.title}" (${task.start_time}–${task.end_time}).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка удаления ячейки');
    }
  };

  const handleClearDay = async () => {
    if (dupBusy) return;
    if (!confirmClearDay) {
      setConfirmClearDay(true);
      return;
    }
    setConfirmClearDay(false);
    setDupBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await window.monolith.clearTasksByDate(selectedDate);
      setEditingTaskId(null);
      await onRefresh();
      setStatusMsg(`Очищено ячеек за ${selectedDate}: ${res.deletedCount}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка очистки дня');
    } finally {
      setDupBusy(false);
    }
  };

  const handleEditStartChange = (nextStart: string) => {
    setEditStart(nextStart);
    const sMin = timeToMinutes(nextStart);
    const eMin = timeToMinutes(editEnd);
    if (eMin <= sMin) {
      setEditEnd(minutesToHHMM(Math.min(23 * 60 + 59, sMin + 60)));
    }
  };

  const startEditTask = (task: Task) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditStart(task.start_time);
    setEditEnd(task.end_time);
    setEditCategory(task.category || 'ФОКУС');
    setErrorMsg('');
    setStatusMsg('');
  };

  const handleSaveEditTask = async (taskId: number) => {
    setErrorMsg('');
    setStatusMsg('');
    if (!editTitle.trim()) {
      setErrorMsg('Введите название слота');
      return;
    }
    if (timeToMinutes(editEnd) <= timeToMinutes(editStart)) {
      setErrorMsg('Время окончания должно быть позже начала');
      return;
    }
    try {
      await window.monolith.updateTask(taskId, {
        title: editTitle.trim(),
        start_time: editStart,
        end_time: editEnd,
        category: editCategory,
      });
      setEditingTaskId(null);
      setStatusMsg('Слот расписания обновлён.');
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка обновления слота');
    }
  };

  const handleDuplicateDay = async (targetDate: string) => {
    if (dupBusy) return;
    setDupBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await window.monolith.duplicateScheduleDay(selectedDate, targetDate, dupOverwrite);
      await onRefresh();
      setStatusMsg(
        res.createdCount > 0
          ? `День ${selectedDate} продублирован на ${targetDate}: +${res.createdCount} сл.`
          : `Все слоты уже присутствуют на ${targetDate}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка дублирования дня');
    } finally {
      setDupBusy(false);
    }
  };

  const handleDuplicateWeek = async (targetAnchor: string) => {
    if (dupBusy) return;
    setDupBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const tgtMon = getMondayOfWeekStr(targetAnchor);
      const tgtSun = addDaysStr(tgtMon, 6);
      const res = await window.monolith.duplicateScheduleWeek(
        selectedDate,
        targetAnchor,
        dupOverwrite
      );
      await onRefresh();
      setStatusMsg(
        res.createdCount > 0
          ? `Неделя скопирована в ${tgtMon.slice(5)}–${tgtSun.slice(5)}: +${res.createdCount} сл.`
          : `Новых слотов для переноса в ${tgtMon.slice(5)}–${tgtSun.slice(5)} нет.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка дублирования недели');
    } finally {
      setDupBusy(false);
    }
  };

  const handleApplyTemplateToWeek = async () => {
    if (dupBusy) return;
    setDupBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const weekMon = getMondayOfWeekStr(selectedDate);
      const res = await window.monolith.applyWeeklyTemplateToRange(weekMon, 7, dupOverwrite);
      await onRefresh();
      setStatusMsg(
        res.createdCount > 0
          ? `Постоянный шаблон применён к неделе: +${res.createdCount} сл.`
          : 'Все доступные слоты шаблона уже есть в этой неделе.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка применения шаблона недели');
    } finally {
      setDupBusy(false);
    }
  };

  const activeTemplateCount = useMemo(
    () => weeklyTemplate.filter((s) => s.active === 1).length,
    [weeklyTemplate]
  );
  const weekMon = useMemo(() => getMondayOfWeekStr(selectedDate), [selectedDate]);
  const weekSun = useMemo(() => addDaysStr(weekMon, 6), [weekMon]);

  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);

  return (
    <div className="space-y-4">
      {/* Top Bar: Mode Switcher (ДЕНЬ | НЕДЕЛЯ | МЕСЯЦ) + DarkDatePicker */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-[#09090B] border border-[#27272A] p-0.5 rounded-[4px]">
            {(
              [
                { id: 'DAY', label: 'ДЕНЬ' },
                { id: 'WEEK', label: 'НЕДЕЛЯ' },
                { id: 'MONTH', label: 'МЕСЯЦ' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeWorkloadMode(m.id)}
                className={`px-3 py-1 font-mono text-xs font-semibold rounded-[3px] transition-colors ${
                  workloadMode === m.id
                    ? 'bg-[#10B981] text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => stepPeriod(-1)}
              className="p-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[3px] text-zinc-300"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <DarkDatePicker value={selectedDate} onChange={onChangeDate} />
            <button
              onClick={() => stepPeriod(1)}
              className="p-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[3px] text-zinc-300"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {!isToday && (
              <button
                onClick={() => onChangeDate(todayStr)}
                className="px-2.5 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[3px] font-mono text-[11px] text-[#10B981]"
              >
                СЕГОДНЯ
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] hover:border-[#10B981]/60 rounded-[4px] font-mono text-[11px] font-semibold text-zinc-200 transition-colors"
            title="Постоянное расписание по дням недели (ПН–ВС)"
          >
            <Repeat className="w-3.5 h-3.5 text-[#10B981]" />
            ПОСТОЯННАЯ НЕДЕЛЯ ({activeTemplateCount})
          </button>

          {workload && (
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              ДИАПАЗОН: <strong className="text-zinc-200">{workload.label}</strong>
            </span>
          )}
          <div className="font-mono text-xs tabular-nums">
            <span className="text-zinc-500">КПД ДНЯ: </span>
            <span className={stats.pct >= 80 ? 'text-[#10B981] font-bold' : 'text-[#EF4444] font-bold'}>
              {stats.pct}%
            </span>
          </div>
          <div
            className={`px-2 py-0.5 rounded-[2px] border font-mono text-[10px] ${
              strictModeGlobal
                ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                : 'border-[#27272A] bg-[#18181B] text-zinc-400'
            }`}
          >
            STRICT MODE: {strictModeGlobal ? 'ВКЛ' : 'ВЫКЛ'}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="px-3 py-2 bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-[4px] flex items-center gap-2 font-mono text-xs text-[#EF4444]">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="px-3 py-2 bg-[#10B981]/10 border border-[#10B981]/40 rounded-[4px] flex items-center gap-2 font-mono text-xs text-[#10B981]">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {workloadMode === 'WEEK' && (
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-semibold text-zinc-300">
              НЕДЕЛЯ {weekMon.slice(5)}–{weekSun.slice(5)}
            </span>
            <button
              type="button"
              disabled={dupBusy}
              onClick={() => handleDuplicateWeek(addDaysStr(selectedDate, 7))}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#10B981] hover:bg-[#059669] disabled:opacity-45 text-zinc-950 font-mono text-[11px] font-bold rounded-[3px] transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              ДУБЛИРОВАТЬ → +7 ДНЕЙ
            </button>
            {activeTemplateCount > 0 && (
              <button
                type="button"
                disabled={dupBusy}
                onClick={handleApplyTemplateToWeek}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] text-zinc-200 font-mono text-[11px] rounded-[3px] transition-colors"
              >
                <Repeat className="w-3.5 h-3.5 text-[#10B981]" />
                ЗАПОЛНИТЬ ИЗ ШАБЛОНА
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DarkDatePicker value={dupWeekTargetDate} onChange={setDupWeekTargetDate} />
            <button
              type="button"
              disabled={dupBusy}
              onClick={() => handleDuplicateWeek(dupWeekTargetDate)}
              className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] text-zinc-200 font-mono text-[11px] rounded-[3px]"
            >
              КОПИРОВАТЬ В НЕДЕЛЮ
            </button>
            <label className="inline-flex items-center gap-1.5 font-mono text-[10px] text-zinc-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dupOverwrite}
                onChange={(e) => setDupOverwrite(e.target.checked)}
                className="accent-[#10B981]"
              />
              Заменять открытые
            </label>
          </div>
        </div>
      )}

      {/* Workload Analytics Panel (Day occupancy strip / Week grid+bars / Month calendar+bars) */}
      {workload && (
        <ScheduleWorkloadPanel
          workload={workload}
          mode={workloadMode}
          onInspectDay={(d) => {
            onChangeDate(d);
            onChangeWorkloadMode('DAY');
          }}
        />
      )}

      {/* Detailed Day Timeline + Slot Editor (shown in DAY mode) */}
      {workloadMode === 'DAY' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          <div className="xl:col-span-7 bg-[#121215] border border-[#27272A] rounded-[6px] p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-zinc-400">
                ТАЙМЛАЙН ДНЯ 05:00 – 23:59 (С ТОЧНОСТЬЮ ДО МИНУТЫ)
              </span>
              <span className="font-mono text-[10px] text-zinc-500">
                АКТИВНЫЙ СЛОТ МОЖНО ПЕРЕВЕСТИ В LOCK-IN
              </span>
            </div>

            <div className="max-h-[560px] xl:max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
              <div
                className="relative select-none"
                style={{ height: `${(END_HOUR - START_HOUR) * PX_PER_HOUR}px` }}
              >
                {hours.map((hr) => {
                  const top = (hr - START_HOUR) * PX_PER_HOUR;
                  return (
                    <div
                      key={hr}
                      className="absolute left-0 right-0 border-t border-[#27272A]"
                      style={{ top: `${top}px`, height: `${PX_PER_HOUR}px` }}
                    >
                      <span className="absolute -top-2 left-0 font-mono text-[10px] text-zinc-500 bg-[#121215] pr-1.5 tabular-nums">
                        {pad2(hr)}:00
                      </span>
                      <div
                        className="absolute left-12 right-0 border-t border-dashed border-[#27272A]/45"
                        style={{ top: `${PX_PER_HOUR / 2}px` }}
                      />
                      <div
                        className="absolute left-12 w-2 border-t border-[#27272A]/60"
                        style={{ top: `${PX_PER_HOUR / 4}px` }}
                      />
                      <div
                        className="absolute left-12 w-2 border-t border-[#27272A]/60"
                        style={{ top: `${(PX_PER_HOUR * 3) / 4}px` }}
                      />
                    </div>
                  );
                })}

                {isToday && nowMinutes >= START_HOUR * 60 && (
                  <div
                    className="absolute left-10 right-0 z-20 pointer-events-none flex items-center"
                    style={{ top: `${nowTopPx}px` }}
                  >
                    <div className="w-2 h-2 rounded-full bg-[#EF4444] -ml-1" />
                    <div className="flex-1 h-[1px] bg-[#EF4444]" />
                    <span className="font-mono text-[9px] text-[#EF4444] bg-[#09090B] border border-[#EF4444]/40 px-1 rounded-[2px] ml-1 tabular-nums">
                      СЕЙЧАС {pad2(now.getHours())}:{pad2(now.getMinutes())}
                    </span>
                  </div>
                )}

                {tasks.map((task) => {
                  const startMin = Math.max(START_HOUR * 60, timeToMinutes(task.start_time));
                  const endMin = Math.min(24 * 60, timeToMinutes(task.end_time));
                  const topPx = ((startMin - START_HOUR * 60) / 60) * PX_PER_HOUR;
                  const heightPx = Math.max(24, ((endMin - startMin) / 60) * PX_PER_HOUR);

                  let styleCls = 'bg-[#18181B] border-[#27272A] text-zinc-200';
                  if (task.status === 'ACTIVE') {
                    styleCls = 'bg-[#10B981]/15 border-[#10B981] text-zinc-100';
                  } else if (task.status === 'DONE') {
                    styleCls = 'bg-[#10B981]/10 border-[#10B981]/40 text-zinc-300';
                  } else if (task.status === 'FAILED') {
                    styleCls = 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]';
                  }

                  const remSec =
                    isToday && task.status === 'ACTIVE'
                      ? Math.max(0, endMin * 60 - nowSecOfDay)
                      : 0;
                  const isLockedFailed =
                    task.status === 'FAILED' && strictModeGlobal && task.strict_locked === 1;
                  const canEditOnTimeline = !isLockedFailed && task.status !== 'DONE';

                  return (
                    <div
                      key={task.id}
                      className={`group absolute left-14 right-2 rounded-[4px] border px-2.5 py-1 flex items-center justify-between gap-1.5 overflow-hidden z-10 ${styleCls}`}
                      style={{ top: `${topPx + 1}px`, height: `${heightPx - 2}px` }}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono text-[10px] opacity-80 shrink-0 tabular-nums">
                          {task.start_time}–{task.end_time}
                        </span>
                        <span className="text-xs font-medium truncate">{task.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {task.status === 'ACTIVE' && (
                          <>
                            <span className="font-mono text-[11px] font-bold text-[#10B981] tabular-nums">
                              {formatCountdownSeconds(remSec)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onEnterLockIn(task)}
                              className="px-1.5 py-0.5 bg-[#10B981] text-zinc-950 font-mono text-[9px] font-bold rounded-[2px]"
                            >
                              LOCK-IN
                            </button>
                          </>
                        )}
                        <span className="hidden sm:inline font-mono text-[10px] font-semibold">
                          {STATUS_RU[task.status]}
                        </span>
                        {canEditOnTimeline && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditTask(task);
                            }}
                            className="hidden sm:inline-flex p-0.5 rounded-[2px] opacity-75 hover:opacity-100 hover:text-[#10B981] transition-colors"
                            title="Изменить ячейку"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(task);
                          }}
                          className="p-0.5 rounded-[2px] opacity-80 hover:opacity-100 hover:bg-[#EF4444]/20 hover:text-[#EF4444] transition-colors"
                          title="Удалить ячейку"
                          aria-label="Удалить ячейку"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="xl:col-span-5 space-y-4">
            <form
              onSubmit={handleCreate}
              className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-zinc-300">
                  + НОВЫЙ ВРЕМЕННОЙ СЛОТ
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleApplyBaseDay}
                    className="px-2.5 py-1 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-zinc-300 hover:text-[#10B981]"
                    title="Заполнить минимальный распорядок дня (подъем, еда, фокус, зал, чтение, отбой)"
                  >
                    + БАЗОВЫЙ ДЕНЬ
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-[#10B981]"
                  >
                    <Sparkles className="w-3 h-3" />
                    ИИ АВТО-ПЛАН
                  </button>
                </div>
              </div>

              {/* Minimal quick slot presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[9px] text-zinc-500 mr-0.5">БЫСТРЫЙ СЛОТ:</span>
                {MINIMAL_SLOT_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyMinimalPreset(p)}
                    title={`${p.title} (${p.durationMin} мин)`}
                    className={`px-2 py-0.5 rounded-[2px] border font-mono text-[10px] transition-colors ${
                      title === p.title
                        ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                        : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-100 hover:border-zinc-500'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Название задачи или выберите шаблон выше..."
                className="w-full bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
              />

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-mono text-[10px] text-zinc-500 mb-1">НАЧАЛО</label>
                  <DarkTimeWheelPicker
                    value={startTime}
                    onChange={handleStartTimeChange}
                    minHour={5}
                    maxHour={23}
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-zinc-500 mb-1">КОНЕЦ</label>
                  <DarkTimeWheelPicker
                    value={endTime}
                    onChange={setEndTime}
                    minHour={5}
                    maxHour={23}
                    align="right"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-zinc-500 mb-1">КАТЕГОРИЯ</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-2 py-1.5 font-mono text-xs text-zinc-100"
                  >
                    {SCHEDULE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                ЗАФИКСИРОВАТЬ СЛОТ
              </button>
            </form>

            <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-[11px] font-semibold tracking-wider text-zinc-400">
                  ИСПОЛНЕНИЕ СЛОТОВ ({tasks.length})
                </div>
                {tasks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      disabled={dupBusy}
                      onClick={() => handleDuplicateDay(addDaysStr(selectedDate, 1))}
                      className="px-2 py-1 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-zinc-300 hover:text-[#10B981]"
                      title="Скопировать расписание этого дня на завтра"
                    >
                      ДУБЛЬ → ЗАВТРА
                    </button>
                    <button
                      type="button"
                      disabled={dupBusy}
                      onClick={() => handleDuplicateDay(addDaysStr(selectedDate, 7))}
                      className="px-2 py-1 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-zinc-300 hover:text-[#10B981]"
                      title="Скопировать расписание на этот же день через неделю"
                    >
                      → +7Д
                    </button>
                    <button
                      type="button"
                      onClick={() => setDupDayOpen((v) => !v)}
                      className={`px-2 py-1 border rounded-[3px] font-mono text-[10px] ${
                        dupDayOpen
                          ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                          : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      ДАТА...
                    </button>
                    <button
                      type="button"
                      disabled={dupBusy}
                      onClick={handleClearDay}
                      className={`px-2 py-1 border rounded-[3px] font-mono text-[10px] transition-colors ${
                        confirmClearDay
                          ? 'bg-[#EF4444] border-[#EF4444] text-zinc-950 font-bold'
                          : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-[#EF4444] hover:border-[#EF4444]/60'
                      }`}
                      title="Удалить все ячейки за выбранный день"
                    >
                      {confirmClearDay ? 'ТОЧНО ОЧИСТИТЬ?' : 'ОЧИСТИТЬ ДЕНЬ'}
                    </button>
                  </div>
                )}
              </div>

              {dupDayOpen && tasks.length > 0 && (
                <div className="p-2.5 bg-[#09090B] border border-[#27272A] rounded-[4px] flex flex-wrap items-center gap-2">
                  <DarkDatePicker value={dupDayTargetDate} onChange={setDupDayTargetDate} />
                  <label className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dupOverwrite}
                      onChange={(e) => setDupOverwrite(e.target.checked)}
                      className="accent-[#10B981]"
                    />
                    Заменять открытые
                  </label>
                  <button
                    type="button"
                    disabled={dupBusy}
                    onClick={() => handleDuplicateDay(dupDayTargetDate)}
                    className="ml-auto px-2.5 py-1 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-[10px] font-bold rounded-[3px]"
                  >
                    СКОПИРОВАТЬ ДЕНЬ
                  </button>
                </div>
              )}

              {tasks.length === 0 ? (
                <div className="py-8 text-center font-mono text-xs text-zinc-600">
                  НЕТ ЗАПЛАНИРОВАННЫХ СЛОТОВ НА {selectedDate}
                </div>
              ) : (
                <div className="space-y-2 max-h-[430px] overflow-y-auto pr-1">
                  {tasks.map((task) => {
                    const isLockedFailed =
                      task.status === 'FAILED' && strictModeGlobal && task.strict_locked === 1;
                    const isEditable = !isLockedFailed && task.status !== 'DONE';
                    const isEditing = editingTaskId === task.id;
                    const endSec = timeToMinutes(task.end_time) * 60;
                    const remSec =
                      isToday && task.status === 'ACTIVE'
                        ? Math.max(0, endSec - nowSecOfDay)
                        : 0;

                    if (isEditing) {
                      return (
                        <div
                          key={task.id}
                          className="p-3 rounded-[4px] border border-[#10B981]/60 bg-[#09090B] space-y-2"
                        >
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full bg-[#121215] border border-[#27272A] focus:border-[#10B981] rounded-[4px] px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <DarkTimeWheelPicker
                              value={editStart}
                              onChange={handleEditStartChange}
                              minHour={5}
                              maxHour={23}
                            />
                            <DarkTimeWheelPicker
                              value={editEnd}
                              onChange={setEditEnd}
                              minHour={5}
                              maxHour={23}
                              align="right"
                            />
                            <select
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="w-full min-h-[34px] bg-[#121215] border border-[#27272A] rounded-[4px] px-2 py-1 font-mono text-xs text-zinc-100"
                            >
                              {SCHEDULE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingTaskId(null)}
                              className="px-2.5 py-1 bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-zinc-300"
                            >
                              ОТМЕНА
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditTask(task.id)}
                              className="px-2.5 py-1 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-[10px] font-bold rounded-[3px]"
                            >
                              СОХРАНИТЬ
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={task.id}
                        className={`p-3 rounded-[4px] border flex items-center justify-between gap-3 ${
                          task.status === 'FAILED'
                            ? 'bg-[#EF4444]/10 border-[#EF4444]/40'
                            : task.status === 'ACTIVE'
                            ? 'bg-[#10B981]/10 border-[#10B981]/60'
                            : task.status === 'DONE'
                            ? 'bg-[#09090B] border-[#27272A] opacity-80'
                            : 'bg-[#09090B] border-[#27272A]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums mb-0.5">
                            <span className="text-zinc-300">
                              {task.start_time}–{task.end_time}
                            </span>
                            <span className="text-zinc-600">·</span>
                            <span className="text-zinc-500">{task.category}</span>
                            {task.template_sync_id && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1 rounded-[2px] border border-[#10B981]/30 text-[9px] text-[#10B981]"
                                title="Создано из постоянного недельного шаблона"
                              >
                                <Repeat className="w-2.5 h-2.5" />
                                ШАБЛОН
                              </span>
                            )}
                            {task.status === 'ACTIVE' && (
                              <span className="text-[#10B981] font-bold">
                                [{formatCountdownSeconds(remSec)}]
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-medium text-zinc-100 truncate">
                            {task.title}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {task.status === 'ACTIVE' && (
                            <button
                              onClick={() => onEnterLockIn(task)}
                              className="px-2 py-1 bg-[#18181B] hover:bg-[#10B981] hover:text-zinc-950 border border-[#27272A] rounded-[2px] font-mono text-[10px] text-zinc-200 transition-colors"
                              title="Режим фокуса"
                            >
                              LOCK-IN
                            </button>
                          )}

                          {isLockedFailed ? (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-1 bg-[#EF4444]/15 text-[#EF4444] font-mono text-[10px] font-semibold rounded-[2px]"
                              title="Статус зафиксирован жестким режимом"
                            >
                              <Lock className="w-3 h-3" />
                              ПРОВАЛ
                            </span>
                          ) : task.status === 'DONE' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#10B981]/15 text-[#10B981] font-mono text-[10px] font-semibold rounded-[2px]">
                              <Check className="w-3 h-3" />
                              ГОТОВО
                            </span>
                          ) : (
                            <>
                              <button
                                onClick={() => handleSetStatus(task, 'DONE')}
                                className="px-2 py-1 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-[10px] font-bold rounded-[2px]"
                              >
                                ЗАКРЫТЬ
                              </button>
                              {isEditable && (
                                <button
                                  type="button"
                                  onClick={() => startEditTask(task)}
                                  className="p-1 text-zinc-500 hover:text-[#10B981]"
                                  title="Изменить слот"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDelete(task)}
                            className="p-1 text-zinc-500 hover:text-[#EF4444]"
                            title="Удалить слот"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <AiAutoScheduleModal
        open={autoModalOpen}
        date={selectedDate}
        onClose={() => setAutoModalOpen(false)}
        onApplied={onRefresh}
      />

      <WeeklyTemplateModal
        open={templateModalOpen}
        selectedDate={selectedDate}
        slots={weeklyTemplate}
        autoApply={autoApplyWeeklyTemplate}
        strictModeGlobal={strictModeGlobal}
        onClose={() => setTemplateModalOpen(false)}
        onRefresh={onRefresh}
      />
    </div>
  );
};
