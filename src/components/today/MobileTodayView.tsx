import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Lock,
  Minus,
  Plus,
  Shield,
  ShieldAlert,
  Target,
  Trash2,
  Wallet,
  Zap,
} from 'lucide-react';
import type {
  AppSettings,
  DailyCheckin,
  FinanceSummary,
  Habit,
  NecessityTag,
  RelapseTrigger,
  SavingsAndDreamsSummary,
  Task,
  TimeOfDay,
} from '../../types';
import type { NavTab } from '../layout/Sidebar';
import { DarkTimeWheelPicker } from '../common/DarkTimeWheelPicker';
import { DailyCheckinCard } from './DailyCheckinCard';
import {
  formatCleanDuration,
  formatCountdownSeconds,
  getTodayStr,
  timeToMinutes,
} from '../../utils/dates';
import { formatMoney, parseDecimalInput } from '../../utils/format';

interface MobileTodayViewProps {
  todayTasks: Task[];
  habits: Habit[];
  financeSummary: FinanceSummary;
  dreamsSummary: SavingsAndDreamsSummary;
  todayCheckin: DailyCheckin | null;
  recentCheckins: DailyCheckin[];
  settings: AppSettings;
  nowMs: number;
  activeTask: Task | null;
  onEnterLockIn: (task?: Task) => void;
  onNavigate: (tab: NavTab) => void;
  onRefresh: () => Promise<void>;
}

const TRIGGERS: RelapseTrigger[] = ['Стресс', 'Усталость', 'Скука', 'Окружение', 'Позднее время'];

function currentTimeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 12) return 'Утро';
  if (hour >= 12 && hour < 18) return 'День';
  if (hour >= 18 && hour < 23) return 'Вечер';
  return 'Ночь';
}

export const MobileTodayView: React.FC<MobileTodayViewProps> = ({
  todayTasks,
  habits,
  financeSummary,
  dreamsSummary,
  todayCheckin,
  recentCheckins,
  settings,
  nowMs,
  activeTask,
  onEnterLockIn,
  onNavigate,
  onRefresh,
}) => {
  const now = new Date(nowMs);
  const todayStr = getTodayStr(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowSecOfDay = nowMin * 60 + now.getSeconds();

  const [addSlotOpen, setAddSlotOpen] = useState(false);
  const [slotTitle, setSlotTitle] = useState('');
  const [slotStart, setSlotStart] = useState('14:00');
  const [slotEnd, setSlotEnd] = useState('15:00');
  const [slotCategory, setSlotCategory] = useState('ФОКУС');

  const [txMode, setTxMode] = useState<'NONE' | 'INCOME' | 'EXPENSE'>('NONE');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Еда');
  const [txNecessity, setTxNecessity] = useState<NecessityTag>('ESSENTIAL');

  const [relapseHabitId, setRelapseHabitId] = useState<number | null>(null);
  const [selectedTrigger, setSelectedTrigger] = useState<RelapseTrigger>('Стресс');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const positiveHabits = useMemo(() => habits.filter((h) => h.type === 'POSITIVE'), [habits]);
  const negativeHabits = useMemo(() => habits.filter((h) => h.type === 'NEGATIVE'), [habits]);

  const upcomingTask = useMemo(() => {
    if (activeTask) return activeTask;
    return (
      todayTasks.find(
        (t) => t.status === 'PENDING' && timeToMinutes(t.start_time) >= nowMin
      ) || null
    );
  }, [activeTask, todayTasks, nowMin]);

  const doneCount = todayTasks.filter((t) => t.status === 'DONE').length;
  const posDoneCount = positiveHabits.filter((h) => h.completed_today).length;

  const remSec = activeTask
    ? Math.max(0, timeToMinutes(activeTask.end_time) * 60 - nowSecOfDay)
    : 0;
  const activeTotalSec = activeTask
    ? Math.max(60, (timeToMinutes(activeTask.end_time) - timeToMinutes(activeTask.start_time)) * 60)
    : 1;
  const activePct = activeTask
    ? Math.min(100, Math.max(0, Math.round(((activeTotalSec - remSec) / activeTotalSec) * 100)))
    : 0;

  const limitPct =
    financeSummary.dailyLimit > 0
      ? Math.min(100, Math.round((financeSummary.todayExpense / financeSummary.dailyLimit) * 100))
      : 0;
  const isOverLimit = financeSummary.todayExpense > financeSummary.dailyLimit;

  const handleToggleTask = async (t: Task) => {
    setBusyKey(`task-${t.id}`);
    setActionError('');
    try {
      const nextStatus = t.status === 'DONE' ? 'PENDING' : 'DONE';
      await window.monolith.updateTask(t.id, { status: nextStatus });
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Не удалось обновить слот');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteTask = async (t: Task) => {
    setBusyKey(`del-task-${t.id}`);
    setActionError('');
    try {
      await window.monolith.deleteTask(t.id);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Не удалось удалить слот');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateQuickSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotTitle.trim()) return;
    setBusyKey('create-slot');
    setActionError('');
    try {
      await window.monolith.createTask({
        title: slotTitle.trim(),
        date: todayStr,
        start_time: slotStart,
        end_time: slotEnd,
        category: slotCategory,
        strict_locked: settings.strict_mode,
      });
      setSlotTitle('');
      setAddSlotOpen(false);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Ошибка создания слота (проверьте время конца > старта)');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateQuickTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (txMode === 'NONE') return;
    const num = parseDecimalInput(txAmount);
    if (!Number.isFinite(num) || num <= 0) {
      setActionError('Укажите корректную сумму больше 0.');
      return;
    }
    setBusyKey('create-tx');
    setActionError('');
    try {
      await window.monolith.createTransaction({
        date: todayStr,
        type: txMode,
        amount: num,
        category: txCategory.trim() || (txMode === 'INCOME' ? 'Доход' : 'Прочее'),
        necessity: txMode === 'INCOME' ? 'INCOME' : txNecessity,
        description: txMode === 'INCOME' ? 'Быстрый доход' : 'Быстрая трата',
      });
      setTxAmount('');
      setTxMode('NONE');
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Не удалось записать операцию');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmRelapse = async () => {
    if (!relapseHabitId) return;
    setBusyKey(`relapse-${relapseHabitId}`);
    setActionError('');
    try {
      await window.monolith.logRelapse({
        habit_id: relapseHabitId,
        trigger: selectedTrigger,
        time_of_day: currentTimeOfDay(now.getHours()),
        used_counter_action: false,
      });
      setRelapseHabitId(null);
      await onRefresh();
    } catch (err: any) {
      setActionError(err?.message || 'Ошибка фиксации срыва');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Daily KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-3">
          <div className="font-mono text-[10px] text-zinc-500">СЛОТЫ</div>
          <div className="font-mono text-lg font-bold text-zinc-100 tabular-nums mt-0.5">
            {doneCount}/{todayTasks.length}
          </div>
        </div>
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-3">
          <div className="font-mono text-[10px] text-zinc-500">ПРИВЫЧКИ</div>
          <div className="font-mono text-lg font-bold text-[#10B981] tabular-nums mt-0.5">
            {posDoneCount}/{positiveHabits.length}
          </div>
        </div>
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-3">
          <div className="font-mono text-[10px] text-zinc-500">ТРАТЫ СЕГОДНЯ</div>
          <div
            className={`font-mono text-lg font-bold tabular-nums mt-0.5 truncate ${
              isOverLimit ? 'text-[#EF4444]' : 'text-zinc-100'
            }`}
          >
            {formatMoney(financeSummary.todayExpense, settings.currency_symbol)}
          </div>
        </div>
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-3">
          <div className="font-mono text-[10px] text-zinc-500 truncate">
            {dreamsSummary.primaryDream ? dreamsSummary.primaryDream.title : 'ГЛАВНАЯ ЦЕЛЬ'}
          </div>
          <div className="font-mono text-lg font-bold text-[#10B981] tabular-nums mt-0.5">
            {dreamsSummary.primaryDream ? `${dreamsSummary.primaryProgressPct}%` : '—'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      <div className="xl:col-span-7 space-y-4">
      {/* Active / Next Slot Card */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-[#10B981]">
            <Zap className="w-3.5 h-3.5" />
            {activeTask ? 'АКТИВНЫЙ ТАЙМ-СЛОТ' : 'БЛИЖАЙШИЙ СЛОТ'}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('schedule')}
            className="font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
          >
            ВСЁ РАСПИСАНИЕ →
          </button>
        </div>

        {activeTask ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-base font-semibold text-zinc-100 truncate">
                  {activeTask.title}
                </div>
                <div className="font-mono text-xs text-zinc-400 mt-0.5 tabular-nums">
                  {activeTask.start_time} – {activeTask.end_time} · {activeTask.category}
                </div>
              </div>
              <div className="font-mono text-2xl font-bold text-[#10B981] tabular-nums shrink-0">
                {formatCountdownSeconds(remSec)}
              </div>
            </div>
            <div className="h-1.5 bg-[#09090B] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#10B981] transition-all"
                style={{ width: `${activePct}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onEnterLockIn(activeTask)}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-100"
              >
                <Lock className="w-3.5 h-3.5 text-[#10B981]" />
                LOCK-IN
              </button>
              <button
                type="button"
                disabled={busyKey === `task-${activeTask.id}`}
                onClick={() => void handleToggleTask(activeTask)}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
              >
                <Check className="w-3.5 h-3.5" />
                ЗАКРЫТЬ (DONE)
              </button>
            </div>
          </>
        ) : upcomingTask ? (
          <div className="flex items-center justify-between gap-3 bg-[#09090B] border border-[#27272A] rounded-[4px] p-3">
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-100 truncate">
                {upcomingTask.title}
              </div>
              <div className="font-mono text-[11px] text-zinc-400 tabular-nums">
                Старт в {upcomingTask.start_time} – {upcomingTask.end_time}
              </div>
            </div>
            <span className="px-2 py-1 bg-[#121215] border border-[#27272A] rounded-[4px] font-mono text-[10px] text-zinc-300 shrink-0">
              {upcomingTask.category}
            </span>
          </div>
        ) : (
          <div className="font-mono text-xs text-zinc-500">
            На сегодня активных слотов нет. Добавьте блок ниже или откройте Расписание.
          </div>
        )}
      </div>

      {actionError && (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-[6px] px-3.5 py-2.5 font-mono text-xs text-[#EF4444]">
          {actionError}
        </div>
      )}

      {/* Daily Wellness Check-in */}
      <DailyCheckinCard
        checkin={todayCheckin}
        recentCheckins={recentCheckins}
        date={todayStr}
        onSaved={onRefresh}
      />

      {/* Today's Timeline & Quick Add */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-zinc-200">
            <Clock className="w-3.5 h-3.5 text-[#10B981]" />
            СЛОТЫ НА СЕГОДНЯ
          </span>
          <button
            type="button"
            onClick={() => setAddSlotOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] font-mono text-[10px] text-[#10B981]"
          >
            <Plus className="w-3 h-3" /> БЫСТРЫЙ СЛОТ
          </button>
        </div>

        {addSlotOpen && (
          <form
            onSubmit={handleCreateQuickSlot}
            className="bg-[#09090B] border border-[#27272A] rounded-[4px] p-3 space-y-2.5"
          >
            <input
              type="text"
              value={slotTitle}
              onChange={(e) => setSlotTitle(e.target.value)}
              placeholder="Задача (например: Глубокий код 90 мин)"
              className="w-full bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-[#10B981]"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="font-mono text-[9px] text-zinc-500 mb-1">СТАРТ</div>
                <DarkTimeWheelPicker value={slotStart} onChange={setSlotStart} />
              </div>
              <div>
                <div className="font-mono text-[9px] text-zinc-500 mb-1">КОНЕЦ</div>
                <DarkTimeWheelPicker value={slotEnd} onChange={setSlotEnd} align="right" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1">
                {['ФОКУС', 'РАБОТА', 'СПОРТ'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSlotCategory(cat)}
                    className={`px-2 py-1 rounded-[4px] border font-mono text-[10px] ${
                      slotCategory === cat
                        ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                        : 'bg-[#121215] border-[#27272A] text-zinc-400'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={busyKey === 'create-slot' || !slotTitle.trim()}
                className="px-3 py-1.5 bg-[#10B981] text-zinc-950 font-mono text-[11px] font-bold rounded-[4px] disabled:opacity-40"
              >
                СОЗДАТЬ
              </button>
            </div>
          </form>
        )}

        {todayTasks.length === 0 ? (
          <div className="font-mono text-xs text-zinc-500 py-2">
            Сегодня слотов пока нет.
          </div>
        ) : (
          <div className="space-y-1.5">
            {todayTasks.map((t) => {
              const isDone = t.status === 'DONE';
              const isFail = t.status === 'FAILED';
              const disabled = isFail && Boolean(t.strict_locked);
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-[4px] border ${
                    isDone
                      ? 'bg-[#10B981]/10 border-[#10B981]/30'
                      : isFail
                      ? 'bg-[#EF4444]/10 border-[#EF4444]/30'
                      : 'bg-[#09090B] border-[#27272A]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled || busyKey === `task-${t.id}`}
                    onClick={() => void handleToggleTask(t)}
                    className={`w-6 h-6 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      isDone
                        ? 'bg-[#10B981] border-[#10B981] text-zinc-950'
                        : isFail
                        ? 'border-[#EF4444] text-[#EF4444]'
                        : 'border-[#27272A] text-transparent hover:border-[#10B981]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-xs truncate ${
                        isDone ? 'line-through text-zinc-400' : 'text-zinc-100'
                      }`}
                    >
                      {t.title}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-500 tabular-nums">
                      {t.start_time}–{t.end_time} · {t.category}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] ${
                      isDone
                        ? 'text-[#10B981]'
                        : isFail
                        ? 'text-[#EF4444]'
                        : 'text-zinc-500'
                    }`}
                  >
                    {t.status}
                  </span>
                  <button
                    type="button"
                    disabled={busyKey === `del-task-${t.id}`}
                    onClick={() => void handleDeleteTask(t)}
                    className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-[4px] text-zinc-500 hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors shrink-0"
                    title="Удалить слот"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>

      <div className="xl:col-span-5 space-y-4">
      {/* Daily Habits & Urge Defense */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-zinc-200">
            <ShieldAlert className="w-3.5 h-3.5 text-[#10B981]" />
            ПРИВЫЧКИ И ПРОТОКОЛ ЧИСТОТЫ
          </span>
          <button
            type="button"
            onClick={() => onNavigate('habits')}
            className="font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
          >
            ВСЕ ПРИВЫЧКИ →
          </button>
        </div>

        {positiveHabits.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {positiveHabits.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={async () => {
                  await window.monolith.togglePositiveHabit(h.id, todayStr);
                  await onRefresh();
                }}
                className={`flex items-center justify-between px-3 py-2.5 rounded-[4px] border text-left transition-colors ${
                  h.completed_today
                    ? 'bg-[#10B981]/15 border-[#10B981]/50 text-zinc-100'
                    : 'bg-[#09090B] border-[#27272A] text-zinc-300'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="text-xs font-medium truncate">{h.name}</div>
                  <div className="font-mono text-[10px] text-zinc-500">
                    Серия: {h.streak_days || 0} д.
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                    h.completed_today
                      ? 'bg-[#10B981] border-[#10B981] text-zinc-950'
                      : 'border-[#27272A]'
                  }`}
                >
                  {h.completed_today && <Check className="w-3.5 h-3.5" />}
                </div>
              </button>
            ))}
          </div>
        )}

        {negativeHabits.length > 0 && (
          <div className="space-y-2 pt-1">
            {negativeHabits.map((h) => {
              const cleanLabel = formatCleanDuration(h.clean_since, nowMs).label;
              return (
                <div
                  key={h.id}
                  className="bg-[#09090B] border border-[#27272A] rounded-[4px] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-100 truncate">{h.name}</div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        {h.counter_action || 'Без контр-действия'}
                      </div>
                    </div>
                    <div className="font-mono text-xs font-bold text-[#10B981] tabular-nums shrink-0">
                      {cleanLabel}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await window.monolith.logUrgeDefeat(h.id, 'Оперативный пульт');
                        await onRefresh();
                      }}
                      className="flex items-center justify-center gap-1 py-1.5 bg-[#10B981]/10 hover:bg-[#10B981]/20 border border-[#10B981]/40 rounded-[4px] font-mono text-[10px] text-[#10B981]"
                    >
                      <Shield className="w-3 h-3" /> ОТБИЛ ({h.urge_defeats_count || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRelapseHabitId((cur) => (cur === h.id ? null : h.id))
                      }
                      className="py-1.5 bg-[#121215] hover:bg-[#EF4444]/15 border border-[#27272A] hover:border-[#EF4444]/40 rounded-[4px] font-mono text-[10px] text-zinc-300"
                    >
                      СРЫВ
                    </button>
                  </div>

                  {relapseHabitId === h.id && (
                    <div className="pt-2 border-t border-[#27272A] space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {TRIGGERS.map((tr) => (
                          <button
                            key={tr}
                            type="button"
                            onClick={() => setSelectedTrigger(tr)}
                            className={`px-2 py-1 rounded-[4px] border font-mono text-[10px] ${
                              selectedTrigger === tr
                                ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]'
                                : 'bg-[#121215] border-[#27272A] text-zinc-400'
                            }`}
                          >
                            {tr}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleConfirmRelapse}
                        className="w-full py-1.5 bg-[#EF4444] text-zinc-950 font-mono text-[10px] font-bold rounded-[4px]"
                      >
                        ПОДТВЕРДИТЬ СРЫВ И СБРОСИТЬ ТАЙМЕР
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {habits.length === 0 && (
          <div className="font-mono text-xs text-zinc-500">
            Привычки не заданы. Нажмите «ВСЕ ПРИВЫЧКИ» чтобы создать план.
          </div>
        )}
      </div>

      {/* Pocket Finance + Primary Dream */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-zinc-200">
            <Wallet className="w-3.5 h-3.5 text-[#10B981]" />
            ФИНАНСЫ И ЦЕЛЬ
          </span>
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
          >
            ЛИЧНЫЙ БАНК →
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 bg-[#09090B] border border-[#27272A] rounded-[4px] p-3">
          <div>
            <div className="font-mono text-[10px] text-zinc-500">ТЕКУЩИЙ БАЛАНС</div>
            <div className="font-mono text-base font-bold text-zinc-100 tabular-nums">
              {formatMoney(financeSummary.balance, settings.currency_symbol)}
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] text-zinc-500">
              ЛИМИТ ({formatMoney(financeSummary.dailyLimit, settings.currency_symbol)})
            </div>
            <div className="h-1.5 bg-[#18181B] rounded-full overflow-hidden mt-2">
              <div
                className={`h-full ${isOverLimit ? 'bg-[#EF4444]' : 'bg-[#10B981]'}`}
                style={{ width: `${limitPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setTxMode((m) => (m === 'EXPENSE' ? 'NONE' : 'EXPENSE'));
              setTxCategory('Еда');
              setTxNecessity('ESSENTIAL');
            }}
            className="flex items-center justify-center gap-1.5 py-2 bg-[#09090B] hover:bg-[#EF4444]/10 border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-200"
          >
            <Minus className="w-3.5 h-3.5 text-[#EF4444]" /> РАСХОД
          </button>
          <button
            type="button"
            onClick={() => {
              setTxMode((m) => (m === 'INCOME' ? 'NONE' : 'INCOME'));
              setTxCategory('Доход');
            }}
            className="flex items-center justify-center gap-1.5 py-2 bg-[#09090B] hover:bg-[#10B981]/10 border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-200"
          >
            <Plus className="w-3.5 h-3.5 text-[#10B981]" /> ДОХОД
          </button>
        </div>

        {txMode !== 'NONE' && (
          <form
            onSubmit={handleCreateQuickTx}
            className="bg-[#09090B] border border-[#27272A] rounded-[4px] p-3 space-y-2"
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder={`Сумма (${settings.currency_symbol})`}
                className="bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 font-mono text-xs text-zinc-100 focus:outline-none focus:border-[#10B981]"
              />
              <input
                type="text"
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                placeholder="Категория"
                className="bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-[#10B981]"
              />
            </div>
            {txMode === 'EXPENSE' && (
              <div className="flex gap-1.5">
                {(['ESSENTIAL', 'WASTE', 'INVESTMENT'] as NecessityTag[]).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTxNecessity(tag)}
                    className={`flex-1 py-1 rounded-[4px] border font-mono text-[10px] ${
                      txNecessity === tag
                        ? tag === 'WASTE'
                          ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]'
                          : 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                        : 'bg-[#121215] border-[#27272A] text-zinc-400'
                    }`}
                  >
                    {tag === 'ESSENTIAL' ? 'БАЗА' : tag === 'WASTE' ? 'МУСОР' : 'ИНВЕСТ'}
                  </button>
                ))}
              </div>
            )}
            <button
              type="submit"
              disabled={busyKey === 'create-tx'}
              className="w-full py-2 bg-[#10B981] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
            >
              ЗАПИСАТЬ ОПЕРАЦИЮ
            </button>
          </form>
        )}

        {dreamsSummary.primaryDream && (
          <div className="bg-[#09090B] border border-[#27272A] rounded-[4px] p-3 space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[10px]">
              <span className="inline-flex items-center gap-1 text-zinc-300 truncate">
                <Target className="w-3 h-3 text-[#10B981]" />
                {dreamsSummary.primaryDream.title}
              </span>
              <span className="text-[#10B981] font-bold tabular-nums">
                {dreamsSummary.primaryProgressPct}%
              </span>
            </div>
            <div className="h-1.5 bg-[#18181B] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#10B981]"
                style={{ width: `${Math.min(100, dreamsSummary.primaryProgressPct)}%` }}
              />
            </div>
          </div>
        )}
      </div>
      </div>
      </div>
    </div>
  );
};
