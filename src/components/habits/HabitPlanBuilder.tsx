import React, { useMemo, useState } from 'react';
import { Check, Layers, Plus, ShieldAlert, Sparkles, X } from 'lucide-react';
import type { Habit, HabitType } from '../../types';

export interface HabitPresetItem {
  id: string;
  name: string;
  type: HabitType;
  tag: string;
  counter_action?: string;
}

export const POSITIVE_HABIT_PRESETS: HabitPresetItem[] = [
  { id: 'pos-workout', name: 'Силовая тренировка / Кардио', type: 'POSITIVE', tag: 'ЗДОРОВЬЕ' },
  { id: 'pos-morning', name: 'Утренняя зарядка и разминка (15 мин)', type: 'POSITIVE', tag: 'РЕЖИМ' },
  { id: 'pos-deepwork', name: 'Глубокий фокус без отвлечений (90 мин+)', type: 'POSITIVE', tag: 'ФОКУС' },
  { id: 'pos-read', name: 'Чтение профильной литературы (30 стр.)', type: 'POSITIVE', tag: 'ОБУЧЕНИЕ' },
  { id: 'pos-sleep', name: 'Отбой в целевое время / Сон 7.5–8 ч', type: 'POSITIVE', tag: 'РЕЖИМ' },
  { id: 'pos-steps', name: '10 000 шагов / Прогулка без наушников', type: 'POSITIVE', tag: 'ЗДОРОВЬЕ' },
  { id: 'pos-water', name: 'Водный баланс (2 л чистой воды)', type: 'POSITIVE', tag: 'ЗДОРОВЬЕ' },
  { id: 'pos-cold', name: 'Контрастный / холодный душ утром', type: 'POSITIVE', tag: 'ВОЛЯ' },
  { id: 'pos-plan', name: 'Вечернее планирование слотов на завтра', type: 'POSITIVE', tag: 'ДИСЦИПЛИНА' },
  { id: 'pos-budget', name: 'Контроль расходов дня (0 неучтенных трат)', type: 'POSITIVE', tag: 'ФИНАНСЫ' },
  { id: 'pos-skill', name: 'Практика ключевого навыка / языка (30 мин)', type: 'POSITIVE', tag: 'ОБУЧЕНИЕ' },
  { id: 'pos-detox', name: 'Без экранов за 60 минут до сна', type: 'POSITIVE', tag: 'РЕЖИМ' },
];

export const NEGATIVE_HABIT_PRESETS: HabitPresetItem[] = [
  {
    id: 'neg-scroll',
    name: 'Бесцельный скроллинг / Соцсети',
    type: 'NEGATIVE',
    tag: 'ВНИМАНИЕ',
    counter_action: 'Убрать телефон в другую комнату на 20 мин + 20 приседаний + 1 рабочий слот',
  },
  {
    id: 'neg-procrastinate',
    name: 'Прокрастинация / Откладывание старта',
    type: 'NEGATIVE',
    tag: 'ДИСЦИПЛИНА',
    counter_action: 'Правило 5 минут: открыть целевую задачу и сделать ровно 1 первый шаг',
  },
  {
    id: 'neg-junkfood',
    name: 'Фастфуд, сладкое и мусорная еда',
    type: 'NEGATIVE',
    tag: 'ЗДОРОВЬЕ',
    counter_action: 'Выпить 400 мл воды + белковый прием пищи + 10 мин быстрой ходьбы',
  },
  {
    id: 'neg-impulsebuy',
    name: 'Импульсивные покупки и WASTE-траты',
    type: 'NEGATIVE',
    tag: 'ФИНАНСЫ',
    counter_action: 'Заморозка покупки на 72 часа и расчет сдвига Главной Мечты в днях',
  },
  {
    id: 'neg-nicotine',
    name: 'Курение / Вейп / Никотин',
    type: 'NEGATIVE',
    tag: 'ЗАВИСИМОСТЬ',
    counter_action: 'Дыхание 4-7-8 (3 цикла) + стакан холодной воды + выйти с рабочего места на 3 мин',
  },
  {
    id: 'neg-latescreen',
    name: 'Поздний отбой / Залипание в экран ночью',
    type: 'NEGATIVE',
    tag: 'РЕЖИМ',
    counter_action: 'Перенести зарядку телефона на кухню в 22:45 + бумажная книга на 15 мин',
  },
  {
    id: 'neg-games',
    name: 'Видеоигры / Сериалы вне расписания',
    type: 'NEGATIVE',
    tag: 'ВРЕМЯ',
    counter_action: 'Закрыть клиент и сразу запустить Lock-in таймер на 15 мин ключевой задачи',
  },
  {
    id: 'neg-caffeine',
    name: 'Кофеин и энергетики во второй половине дня',
    type: 'NEGATIVE',
    tag: 'ЗДОРОВЬЕ',
    counter_action: 'Заменить на воду с лимоном или травяной чай + 5 мин разминки',
  },
  {
    id: 'neg-alcohol',
    name: 'Алкоголь',
    type: 'NEGATIVE',
    tag: 'ЗДОРОВЬЕ',
    counter_action: 'Выпить 500 мл минеральной воды + плотный ужин + 20 мин прогулка',
  },
];

interface HabitPlanBuilderProps {
  existingHabits: Habit[];
  onAddBatch: (items: Array<{ name: string; type: HabitType; counter_action?: string }>) => Promise<void>;
  onKeepOpen?: () => void;
  onClose?: () => void;
}

export const HabitPlanBuilder: React.FC<HabitPlanBuilderProps> = ({
  existingHabits,
  onAddBatch,
  onKeepOpen,
  onClose,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customType, setCustomType] = useState<HabitType>('POSITIVE');
  const [customName, setCustomName] = useState('');
  const [customCounter, setCustomCounter] = useState('');
  const [saving, setSaving] = useState(false);

  const existingKeys = useMemo(() => {
    return new Set(existingHabits.map((h) => `${h.type}:${h.name.trim().toLowerCase()}`));
  }, [existingHabits]);

  const allPresets = useMemo(
    () => [...POSITIVE_HABIT_PRESETS, ...NEGATIVE_HABIT_PRESETS],
    []
  );

  const togglePreset = (preset: HabitPresetItem) => {
    const key = `${preset.type}:${preset.name.trim().toLowerCase()}`;
    if (existingKeys.has(key)) return;
    setSelectedIds((prev) =>
      prev.includes(preset.id) ? prev.filter((id) => id !== preset.id) : [...prev, preset.id]
    );
  };

  const handleApplySelected = async () => {
    const items = allPresets
      .filter((p) => selectedIds.includes(p.id))
      .map((p) => ({
        name: p.name,
        type: p.type,
        counter_action: p.counter_action || '',
      }));
    if (items.length === 0) return;
    setSaving(true);
    try {
      await onAddBatch(items);
      setSelectedIds([]);
      onClose?.();
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAddPreset = async (e: React.MouseEvent, preset: HabitPresetItem) => {
    e.stopPropagation();
    const key = `${preset.type}:${preset.name.trim().toLowerCase()}`;
    if (existingKeys.has(key)) return;
    setSaving(true);
    try {
      onKeepOpen?.();
      await onAddBatch([
        {
          name: preset.name,
          type: preset.type,
          counter_action: preset.counter_action || '',
        },
      ]);
      setSelectedIds((prev) => prev.filter((id) => id !== preset.id));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    setSaving(true);
    try {
      onKeepOpen?.();
      await onAddBatch([
        {
          name: customName.trim(),
          type: customType,
          counter_action: customType === 'NEGATIVE' ? customCounter.trim() : '',
        },
      ]);
      setCustomName('');
      setCustomCounter('');
    } finally {
      setSaving(false);
    }
  };

  const renderPresetList = (items: HabitPresetItem[], accent: 'POSITIVE' | 'NEGATIVE') => (
    <div className="space-y-1.5 max-h-[290px] overflow-y-auto pr-1">
      {items.map((preset) => {
        const key = `${preset.type}:${preset.name.trim().toLowerCase()}`;
        const alreadyInPlan = existingKeys.has(key);
        const isSelected = selectedIds.includes(preset.id);

        return (
          <div
            key={preset.id}
            onClick={() => togglePreset(preset)}
            role="button"
            tabIndex={alreadyInPlan ? -1 : 0}
            className={`p-2.5 rounded-[4px] border flex items-start justify-between gap-2.5 transition-colors ${
              alreadyInPlan
                ? 'bg-[#09090B]/60 border-[#27272A]/60 opacity-55 cursor-default'
                : isSelected
                ? accent === 'POSITIVE'
                  ? 'bg-[#10B981]/10 border-[#10B981] cursor-pointer'
                  : 'bg-[#EF4444]/10 border-[#EF4444] cursor-pointer'
                : 'bg-[#09090B] border-[#27272A] hover:border-zinc-600 cursor-pointer'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <span
                className={`mt-0.5 w-4 h-4 rounded-[3px] border flex items-center justify-center shrink-0 ${
                  alreadyInPlan
                    ? 'bg-zinc-800 border-zinc-700 text-zinc-400'
                    : isSelected
                    ? accent === 'POSITIVE'
                      ? 'bg-[#10B981] border-[#10B981] text-zinc-950'
                      : 'bg-[#EF4444] border-[#EF4444] text-zinc-950'
                    : 'bg-[#121215] border-[#27272A] text-transparent'
                }`}
              >
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-zinc-200">{preset.name}</span>
                  <span className="font-mono text-[9px] px-1.5 py-0.5 bg-[#121215] border border-[#27272A] rounded-[2px] text-zinc-400">
                    {preset.tag}
                  </span>
                </div>
                {preset.counter_action && (
                  <div className="font-mono text-[10px] text-zinc-500 mt-1 leading-snug">
                    Контр-действие: {preset.counter_action}
                  </div>
                )}
              </div>
            </div>

            {alreadyInPlan ? (
              <span className="font-mono text-[9px] px-1.5 py-0.5 bg-[#18181B] border border-[#27272A] rounded-[2px] text-zinc-400 shrink-0">
                В ПЛАНЕ
              </span>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={(e) => handleQuickAddPreset(e, preset)}
                className="px-2 py-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-zinc-300 hover:text-zinc-100 shrink-0"
                title="Быстро добавить 1 привычку"
              >
                +
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#27272A] pb-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs font-semibold tracking-wider text-zinc-100">
            <Layers className="w-4 h-4 text-[#10B981]" />
            ПЛАН ПРИВЫЧЕК // ПЕРЕЧЕНЬ И СОЗДАНИЕ СВОИХ
          </div>
          <p className="font-mono text-[10px] text-zinc-500 mt-0.5">
            ОТМЕТЬТЕ ГОТОВЫЕ ПРИВЫЧКИ ИЗ КАТАЛОГА ИЛИ СОЗДАЙТЕ СОБСТВЕННУЮ НИЖЕ
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={handleApplySelected}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'СОХРАНЕНИЕ...' : `ДОБАВИТЬ В ПЛАН (${selectedIds.length})`}
            </button>
          )}
          {onClose && existingHabits.length > 0 && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] text-zinc-400 hover:text-zinc-200"
              title="Свернуть план привычек"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Two preset columns: Positive & Negative */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between font-mono text-[11px] font-semibold text-[#10B981]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              СОЗИДАТЕЛЬНЫЕ (К ВНЕДРЕНИЮ)
            </span>
            <span className="text-[10px] text-zinc-500">{POSITIVE_HABIT_PRESETS.length} ВАРИАНТОВ</span>
          </div>
          {renderPresetList(POSITIVE_HABIT_PRESETS, 'POSITIVE')}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between font-mono text-[11px] font-semibold text-[#EF4444]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              ДЕСТРУКТИВНЫЕ (К ИСКОРЕНЕНИЮ)
            </span>
            <span className="text-[10px] text-zinc-500">{NEGATIVE_HABIT_PRESETS.length} ВАРИАНТОВ</span>
          </div>
          {renderPresetList(NEGATIVE_HABIT_PRESETS, 'NEGATIVE')}
        </div>
      </div>

      {/* Custom Habit Creator */}
      <form
        onSubmit={handleCreateCustom}
        className="pt-3 border-t border-[#27272A] space-y-2"
      >
        <div className="font-mono text-[10px] tracking-wider text-zinc-400">
          СОЗДАТЬ СВОЮ ПРИВЫЧКУ (ЕСЛИ НУЖНОЙ НЕТ В ПЕРЕЧНЕ)
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={customType}
            onChange={(e) => setCustomType(e.target.value as HabitType)}
            className="bg-[#09090B] border border-[#27272A] rounded-[4px] px-2.5 py-1.5 font-mono text-xs text-zinc-200"
          >
            <option value="POSITIVE">СОЗИДАТЕЛЬНАЯ (+)</option>
            <option value="NEGATIVE">ДЕСТРУКТИВНАЯ (-)</option>
          </select>

          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder={
              customType === 'POSITIVE'
                ? 'Своя полезная привычка...'
                : 'Своя вредная привычка для искоренения...'
            }
            className="w-full sm:w-auto flex-1 sm:min-w-[200px] bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
          />

          {customType === 'NEGATIVE' && (
            <input
              type="text"
              value={customCounter}
              onChange={(e) => setCustomCounter(e.target.value)}
              placeholder="Контр-действие при позыве к срыву..."
              className="w-full sm:w-auto flex-1 sm:min-w-[220px] bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
            />
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
          >
            <Plus className="w-3.5 h-3.5" />
            СОЗДАТЬ СВОЮ
          </button>
        </div>
      </form>
    </div>
  );
};
