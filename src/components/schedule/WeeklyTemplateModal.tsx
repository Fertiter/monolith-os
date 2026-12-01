import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  Copy,
  Download,
  Lock,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import type { WeeklyTemplateSlot } from '../../types';
import {
  addDaysStr,
  DAYS_MON_SUN,
  getMonDow,
  getMondayOfWeekStr,
  minutesToHHMM,
  timeToMinutes,
} from '../../utils/dates';
import { DarkTimeWheelPicker } from '../common/DarkTimeWheelPicker';
import { MINIMAL_SLOT_PRESETS, SCHEDULE_CATEGORIES } from './scheduleConstants';

interface WeeklyTemplateModalProps {
  open: boolean;
  selectedDate: string;
  slots: WeeklyTemplateSlot[];
  autoApply: boolean;
  strictModeGlobal: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const WEEKDAYS = [0, 1, 2, 3, 4];
const WEEKEND = [5, 6];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export const WeeklyTemplateModal: React.FC<WeeklyTemplateModalProps> = ({
  open,
  selectedDate,
  slots,
  autoApply,
  strictModeGlobal,
  onClose,
  onRefresh,
}) => {
  const [activeDay, setActiveDay] = useState<number>(() => getMonDow(selectedDate));
  const [formDays, setFormDays] = useState<number[]>(() => [getMonDow(selectedDate)]);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [category, setCategory] = useState('ФОКУС');
  const [strictLocked, setStrictLocked] = useState(true);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDow, setEditDow] = useState<number>(0);
  const [editTitle, setEditTitle] = useState('');
  const [editStart, setEditStart] = useState('09:00');
  const [editEnd, setEditEnd] = useState('10:00');
  const [editCategory, setEditCategory] = useState('ФОКУС');
  const [editStrict, setEditStrict] = useState(true);

  const [dupTargets, setDupTargets] = useState<number[]>([]);
  const [overwriteMode, setOverwriteMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    const dow = getMonDow(selectedDate);
    setActiveDay(dow);
    setFormDays([dow]);
    setDupTargets([]);
    setEditingId(null);
    setErrorMsg('');
    setInfoMsg('');
    setStrictLocked(strictModeGlobal);

    const onBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('monolith:hardware-back', onBack);
    return () => window.removeEventListener('monolith:hardware-back', onBack);
  }, [open, selectedDate, strictModeGlobal, onClose]);

  const countsByDay = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const s of slots) {
      if (s.day_of_week >= 0 && s.day_of_week <= 6) {
        counts[s.day_of_week]++;
      }
    }
    return counts;
  }, [slots]);

  const daySlots = useMemo(
    () =>
      slots
        .filter((s) => s.day_of_week === activeDay)
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [slots, activeDay]
  );

  const activeCount = useMemo(() => slots.filter((s) => s.active === 1).length, [slots]);
  const weekMon = useMemo(() => getMondayOfWeekStr(selectedDate), [selectedDate]);
  const weekSun = useMemo(() => addDaysStr(weekMon, 6), [weekMon]);

  if (!open) return null;

  const selectDayTab = (dow: number) => {
    setActiveDay(dow);
    setFormDays([dow]);
    setDupTargets((prev) => prev.filter((d) => d !== dow));
    setEditingId(null);
    setErrorMsg('');
  };

  const toggleFormDay = (dow: number) => {
    setFormDays((prev) =>
      prev.includes(dow) ? (prev.length > 1 ? prev.filter((d) => d !== dow) : prev) : [...prev, dow]
    );
  };

  const toggleDupTarget = (dow: number) => {
    if (dow === activeDay) return;
    setDupTargets((prev) => (prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow]));
  };

  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    const sMin = timeToMinutes(nextStart);
    const eMin = timeToMinutes(endTime);
    if (eMin <= sMin) {
      setEndTime(minutesToHHMM(Math.min(23 * 60 + 59, sMin + 60)));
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

  const applyPreset = (preset: (typeof MINIMAL_SLOT_PRESETS)[number]) => {
    setTitle(preset.title);
    setCategory(preset.category);
    const sMin = timeToMinutes(startTime);
    setEndTime(minutesToHHMM(Math.min(23 * 60 + 59, sMin + preset.durationMin)));
    setErrorMsg('');
  };

  const runAction = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await fn();
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка операции с шаблоном недели');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAutoApply = () =>
    runAction(async () => {
      await window.monolith.updateSettings({ auto_apply_weekly_template: !autoApply });
      setInfoMsg(
        !autoApply
          ? 'Автозаполнение на 7 дней вперёд включено.'
          : 'Автозаполнение шаблона поставлено на паузу.'
      );
    });

  const handleImportCurrentWeek = () =>
    runAction(async () => {
      const created = await window.monolith.importWeekToTemplate(selectedDate, overwriteMode);
      setInfoMsg(
        created.length > 0
          ? `Перенесено в постоянный шаблон: ${created.length} слот(а) с недели ${weekMon}–${weekSun}.`
          : 'Все слоты этой недели уже присутствуют в шаблоне.'
      );
    });

  const handleApplyToVisibleWeek = () =>
    runAction(async () => {
      const res = await window.monolith.applyWeeklyTemplateToRange(weekMon, 7, overwriteMode);
      setInfoMsg(
        res.createdCount > 0
          ? `Применено к неделе ${weekMon}–${weekSun}: +${res.createdCount} слот(а) (прошедшие окна не создавались).`
          : `Новых или заменяемых слотов для недели ${weekMon}–${weekSun} не найдено.`
      );
    });

  const handleCreateSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Введите название постоянного слота');
      return;
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      setErrorMsg('Время окончания должно быть позже начала');
      return;
    }
    await runAction(async () => {
      const created = await window.monolith.createWeeklyTemplateSlots({
        days_of_week: formDays,
        title: title.trim(),
        start_time: startTime,
        end_time: endTime,
        category,
        strict_locked: strictLocked,
      });
      setTitle('');
      setInfoMsg(`Добавлено в шаблон: ${created.length} слот(а).`);
    });
  };

  const startEditing = (slot: WeeklyTemplateSlot) => {
    setEditingId(slot.id);
    setEditDow(slot.day_of_week);
    setEditTitle(slot.title);
    setEditStart(slot.start_time);
    setEditEnd(slot.end_time);
    setEditCategory(slot.category);
    setEditStrict(slot.strict_locked === 1);
    setErrorMsg('');
  };

  const handleSaveEdit = (id: number) =>
    runAction(async () => {
      await window.monolith.updateWeeklyTemplateSlot(id, {
        day_of_week: editDow,
        title: editTitle.trim(),
        start_time: editStart,
        end_time: editEnd,
        category: editCategory,
        strict_locked: editStrict,
      });
      setEditingId(null);
      setInfoMsg('Слот шаблона и будущие открытые задачи обновлены.');
    });

  const handleToggleSlotActive = (slot: WeeklyTemplateSlot) =>
    runAction(async () => {
      await window.monolith.updateWeeklyTemplateSlot(slot.id, { active: slot.active !== 1 });
      setInfoMsg(
        slot.active === 1
          ? `Слот "${slot.title}" поставлен на паузу.`
          : `Слот "${slot.title}" снова активен.`
      );
    });

  const handleDeleteSlot = (slot: WeeklyTemplateSlot) =>
    runAction(async () => {
      await window.monolith.deleteWeeklyTemplateSlot(slot.id);
      if (editingId === slot.id) setEditingId(null);
      setInfoMsg(`Удалён слот "${slot.title}" из шаблона и будущих неначатых дней.`);
    });

  const handleDuplicateDay = () =>
    runAction(async () => {
      const created = await window.monolith.duplicateWeeklyTemplateDay(
        activeDay,
        dupTargets,
        overwriteMode
      );
      setDupTargets([]);
      setInfoMsg(
        created.length > 0
          ? `Скопировано из ${DAYS_MON_SUN[activeDay]}: ${created.length} слот(а) в выбранные дни.`
          : 'Совпадающие слоты уже существуют в выбранных днях.'
      );
    });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] bg-[#09090B] border border-[#27272A] rounded-[6px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#121215] border-b border-[#27272A] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Repeat className="w-4 h-4 text-[#10B981] shrink-0" />
            <span className="font-mono text-xs font-semibold text-zinc-100 truncate">
              ПОСТОЯННАЯ НЕДЕЛЯ // ШАБЛОН
            </span>
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#10B981]/15 border border-[#10B981]/40 font-mono text-[10px] text-[#10B981] shrink-0">
              {activeCount}/{slots.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-[4px]"
            title="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="p-3.5 sm:p-4 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div className="px-3 py-2 bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-[4px] flex items-center gap-2 font-mono text-xs text-[#EF4444]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="px-3 py-2 bg-[#10B981]/10 border border-[#10B981]/40 rounded-[4px] flex items-center gap-2 font-mono text-xs text-[#10B981]">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Automation + Calendar Week Actions */}
          <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleToggleAutoApply}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] border font-mono text-[11px] font-semibold transition-colors ${
                  autoApply
                    ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                    : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                АВТОЗАПОЛНЕНИЕ (7 ДН.): {autoApply ? 'ВКЛ' : 'ВЫКЛ'}
              </button>

              <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overwriteMode}
                  onChange={(e) => setOverwriteMode(e.target.checked)}
                  className="accent-[#10B981] w-3.5 h-3.5"
                />
                Перезаписывать при переносе / дубле
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || activeCount === 0}
                onClick={handleApplyToVisibleWeek}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10B981] hover:bg-[#059669] disabled:opacity-45 text-zinc-950 font-mono text-[11px] font-bold rounded-[3px] transition-colors"
              >
                <CalendarCheck2 className="w-3.5 h-3.5" />
                ПРИМЕНИТЬ НА НЕДЕЛЮ ({weekMon.slice(5)}–{weekSun.slice(5)})
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleImportCurrentWeek}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] text-zinc-200 font-mono text-[11px] rounded-[3px] transition-colors"
                title="Взять слоты выбранной календарной недели как постоянный шаблон"
              >
                <Download className="w-3.5 h-3.5 text-[#10B981]" />
                ВЗЯТЬ ТЕКУЩУЮ НЕДЕЛЮ В ШАБЛОН
              </button>
            </div>
          </div>

          {/* 7 Weekday Tabs */}
          <div className="grid grid-cols-7 gap-1">
            {DAYS_MON_SUN.map((label, dow) => {
              const active = dow === activeDay;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => selectDayTab(dow)}
                  className={`min-h-[42px] px-1 py-1.5 rounded-[4px] border flex flex-col items-center justify-center font-mono transition-colors ${
                    active
                      ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                      : 'bg-[#121215] border-[#27272A] text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  <span className="text-[11px] font-bold">{label}</span>
                  <span className="text-[9px] opacity-80 tabular-nums">{countsByDay[dow]} сл.</span>
                </button>
              );
            })}
          </div>

          {/* Slots for selected day */}
          <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-zinc-300">
                СЛОТЫ НА {DAYS_MON_SUN[activeDay]} ({daySlots.length})
              </span>
              <span className="font-mono text-[10px] text-zinc-500">
                Редактирование обновляет только будущие неначатые слоты
              </span>
            </div>

            {daySlots.length === 0 ? (
              <div className="py-5 text-center font-mono text-xs text-zinc-600">
                НЕТ СЛОТОВ В ШАБЛОНЕ НА {DAYS_MON_SUN[activeDay]}. ДОБАВЬТЕ НИЖЕ ИЛИ СКОПИРУЙТЕ ДРУГОЙ ДЕНЬ.
              </div>
            ) : (
              <div className="space-y-2">
                {daySlots.map((slot) => {
                  const isEditing = editingId === slot.id;
                  if (isEditing) {
                    return (
                      <div
                        key={slot.id}
                        className="p-3 bg-[#09090B] border border-[#10B981]/60 rounded-[4px] space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center gap-1">
                          {DAYS_MON_SUN.map((dLabel, dow) => (
                            <button
                              key={dLabel}
                              type="button"
                              onClick={() => setEditDow(dow)}
                              className={`px-2 py-1 rounded-[2px] border font-mono text-[10px] ${
                                editDow === dow
                                  ? 'bg-[#10B981] border-[#10B981] text-zinc-950 font-bold'
                                  : 'bg-[#121215] border-[#27272A] text-zinc-400'
                              }`}
                            >
                              {dLabel}
                            </button>
                          ))}
                        </div>

                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full bg-[#121215] border border-[#27272A] focus:border-[#10B981] rounded-[4px] px-2.5 py-2 text-xs text-zinc-100 focus:outline-none"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block font-mono text-[9px] text-zinc-500 mb-1">
                              НАЧАЛО
                            </label>
                            <DarkTimeWheelPicker
                              value={editStart}
                              onChange={handleEditStartChange}
                              minHour={5}
                              maxHour={23}
                            />
                          </div>
                          <div>
                            <label className="block font-mono text-[9px] text-zinc-500 mb-1">
                              КОНЕЦ
                            </label>
                            <DarkTimeWheelPicker
                              value={editEnd}
                              onChange={setEditEnd}
                              minHour={5}
                              maxHour={23}
                              align="right"
                            />
                          </div>
                          <div>
                            <label className="block font-mono text-[9px] text-zinc-500 mb-1">
                              КАТЕГОРИЯ
                            </label>
                            <select
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="w-full min-h-[36px] bg-[#121215] border border-[#27272A] rounded-[4px] px-2 py-1.5 font-mono text-xs text-zinc-100"
                            >
                              {SCHEDULE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editStrict}
                              onChange={(e) => setEditStrict(e.target.checked)}
                              className="accent-[#10B981]"
                            />
                            Strict Lock (фиксировать пропуск)
                          </label>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="min-h-[34px] px-3 py-1 bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[11px] text-zinc-300"
                            >
                              ОТМЕНА
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSaveEdit(slot.id)}
                              className="min-h-[34px] px-3 py-1 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-[11px] font-bold rounded-[3px]"
                            >
                              СОХРАНИТЬ
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={slot.id}
                      className={`p-2.5 bg-[#09090B] border border-[#27272A] rounded-[4px] flex items-center justify-between gap-2 ${
                        slot.active === 0 ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums mb-0.5">
                          <span className="text-zinc-200 font-semibold">
                            {slot.start_time}–{slot.end_time}
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span className="text-zinc-400">{slot.category}</span>
                          {slot.strict_locked === 1 && (
                            <span className="inline-flex items-center gap-0.5 px-1 py-0.2 bg-[#18181B] border border-[#27272A] rounded-[2px] text-[9px] text-zinc-400">
                              <Lock className="w-2.5 h-2.5" />
                              STRICT
                            </span>
                          )}
                          {slot.active === 0 && (
                            <span className="px-1.5 py-0.2 bg-[#EF4444]/15 text-[#EF4444] rounded-[2px] text-[9px] font-semibold">
                              ПАУЗА
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-100 truncate">{slot.title}</div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleSlotActive(slot)}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-[3px] border border-[#27272A] bg-[#18181B] text-zinc-300 hover:text-[#10B981]"
                          title={slot.active === 1 ? 'Поставить на паузу' : 'Включить'}
                        >
                          {slot.active === 1 ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-[#10B981]" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => startEditing(slot)}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-[3px] border border-[#27272A] bg-[#18181B] text-zinc-300 hover:text-[#10B981]"
                          title="Изменить слот шаблона"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteSlot(slot)}
                          className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-[3px] border border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-[#EF4444]"
                          title="Удалить из шаблона"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Duplicate Day inside template */}
            {daySlots.length > 0 && (
              <div className="pt-2.5 mt-2 border-t border-[#27272A] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-zinc-400">
                    ДУБЛИРОВАТЬ {DAYS_MON_SUN[activeDay]} НА ДРУГИЕ ДНИ НЕДЕЛИ:
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDupTargets(WEEKDAYS.filter((d) => d !== activeDay))}
                      className="px-2 py-0.5 bg-[#09090B] border border-[#27272A] rounded-[2px] font-mono text-[9px] text-zinc-400 hover:text-zinc-100"
                    >
                      БУДНИ
                    </button>
                    <button
                      type="button"
                      onClick={() => setDupTargets(WEEKEND.filter((d) => d !== activeDay))}
                      className="px-2 py-0.5 bg-[#09090B] border border-[#27272A] rounded-[2px] font-mono text-[9px] text-zinc-400 hover:text-zinc-100"
                    >
                      ВЫХОДНЫЕ
                    </button>
                    <button
                      type="button"
                      onClick={() => setDupTargets(ALL_DAYS.filter((d) => d !== activeDay))}
                      className="px-2 py-0.5 bg-[#09090B] border border-[#27272A] rounded-[2px] font-mono text-[9px] text-zinc-400 hover:text-zinc-100"
                    >
                      ВСЕ
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {DAYS_MON_SUN.map((dLabel, dow) => {
                    if (dow === activeDay) return null;
                    const selected = dupTargets.includes(dow);
                    return (
                      <button
                        key={dLabel}
                        type="button"
                        onClick={() => toggleDupTarget(dow)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-[3px] border font-mono text-[11px] transition-colors ${
                          selected
                            ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981] font-bold'
                            : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {dLabel}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={busy || dupTargets.length === 0}
                    onClick={handleDuplicateDay}
                    className="min-h-[36px] ml-auto inline-flex items-center gap-1.5 px-3 py-1 bg-[#18181B] hover:bg-[#10B981] hover:text-zinc-950 disabled:opacity-40 border border-[#27272A] rounded-[3px] font-mono text-[11px] font-semibold text-zinc-200 transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    ДУБЛИРОВАТЬ ({dupTargets.length})
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Add recurring slots to template */}
          <form
            onSubmit={handleCreateSlots}
            className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-zinc-300">
                + ДОБАВИТЬ В ПОСТОЯННОЕ РАСПИСАНИЕ
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFormDays([activeDay])}
                  className="px-2 py-0.5 bg-[#09090B] border border-[#27272A] rounded-[2px] font-mono text-[9px] text-zinc-400 hover:text-zinc-100"
                >
                  {DAYS_MON_SUN[activeDay]}
                </button>
                <button
                  type="button"
                  onClick={() => setFormDays([...WEEKDAYS])}
                  className="px-2 py-0.5 bg-[#09090B] border border-[#27272A] rounded-[2px] font-mono text-[9px] text-zinc-400 hover:text-zinc-100"
                >
                  ПН–ПТ
                </button>
                <button
                  type="button"
                  onClick={() => setFormDays([...ALL_DAYS])}
                  className="px-2 py-0.5 bg-[#09090B] border border-[#27272A] rounded-[2px] font-mono text-[9px] text-zinc-400 hover:text-zinc-100"
                >
                  КАЖДЫЙ ДЕНЬ
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {DAYS_MON_SUN.map((dLabel, dow) => {
                const selected = formDays.includes(dow);
                return (
                  <button
                    key={dLabel}
                    type="button"
                    onClick={() => toggleFormDay(dow)}
                    className={`min-h-[34px] rounded-[3px] border font-mono text-[11px] font-semibold transition-colors ${
                      selected
                        ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                        : 'bg-[#09090B] border-[#27272A] text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {dLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[9px] text-zinc-500">БЫСТРЫЙ СЛОТ:</span>
              {MINIMAL_SLOT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`px-2 py-0.5 rounded-[2px] border font-mono text-[10px] ${
                    title === p.title
                      ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                      : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-100'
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
              placeholder="Например: Глубокий фокус / Зал / Изучение языка..."
              className="w-full bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                  className="w-full min-h-[36px] bg-[#09090B] border border-[#27272A] rounded-[4px] px-2 py-1.5 font-mono text-xs text-zinc-100"
                >
                  {SCHEDULE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={strictLocked}
                  onChange={(e) => setStrictLocked(e.target.checked)}
                  className="accent-[#10B981]"
                />
                Strict Lock (фиксировать пропуск в истории)
              </label>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[38px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#10B981] hover:bg-[#059669] disabled:opacity-45 text-zinc-950 font-mono text-xs font-bold rounded-[4px] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                СОХРАНИТЬ В ШАБЛОН ({formDays.length} дн.)
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
