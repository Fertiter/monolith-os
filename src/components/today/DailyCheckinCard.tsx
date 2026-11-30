import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Check, ChevronDown, ChevronUp } from 'lucide-react';
import type { DailyCheckin } from '../../types';
import { getTodayStr } from '../../utils/dates';

interface DailyCheckinCardProps {
  checkin: DailyCheckin | null;
  recentCheckins: DailyCheckin[];
  date?: string;
  onSaved: () => Promise<void>;
}

const MOOD_OPTIONS = [
  { value: 1, short: '1 · РАЗБИТ' },
  { value: 2, short: '2 · ТЯЖЕЛО' },
  { value: 3, short: '3 · РОВНО' },
  { value: 4, short: '4 · СОБРАН' },
  { value: 5, short: '5 · ПИК' },
];

const ENERGY_OPTIONS = [
  { value: 1, short: '1 · ИСТОЩЁН' },
  { value: 2, short: '2 · УСТАЛ' },
  { value: 3, short: '3 · НОРМА' },
  { value: 4, short: '4 · БОДРЫЙ' },
  { value: 5, short: '5 · ЗАРЯЖЕН' },
];

const FOCUS_OPTIONS = ['ТУМАН', 'НОРМА', 'ОСТРЫЙ', 'ТУННЕЛЬ'];
const SLEEP_OPTIONS = ['НЕДОСЫП (<5Ч)', 'ПРЕРЫВИСТЫЙ', 'НОРМА (6-7Ч)', 'ГЛУБОКИЙ (8Ч+)'];
const FACTOR_OPTIONS = [
  'ТЯЖЕЛАЯ РАБОТА',
  'СПОРТ',
  'СТРЕСС',
  'ПЕРЕГРУЗ',
  'КОФЕИН+',
  'СОЦСЕТИ',
  'РЕЖИМ',
];

export const DailyCheckinCard: React.FC<DailyCheckinCardProps> = ({
  checkin,
  recentCheckins,
  date,
  onSaved,
}) => {
  const targetDate = date || getTodayStr();
  const [expanded, setExpanded] = useState(!checkin);
  const [mood, setMood] = useState(checkin?.mood ?? 4);
  const [energy, setEnergy] = useState(checkin?.energy ?? 4);
  const [focusClarity, setFocusClarity] = useState(checkin?.focus_clarity || 'ОСТРЫЙ');
  const [sleepQuality, setSleepQuality] = useState(checkin?.sleep_quality || 'НОРМА (6-7Ч)');
  const [factors, setFactors] = useState<string[]>(checkin?.factors || []);
  const [note, setNote] = useState(checkin?.note || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedToast, setSavedToast] = useState(false);

  const syncedKey = `${targetDate}|${checkin?.updated_at || 'none'}`;
  useEffect(() => {
    setMood(checkin?.mood ?? 4);
    setEnergy(checkin?.energy ?? 4);
    setFocusClarity(checkin?.focus_clarity || 'ОСТРЫЙ');
    setSleepQuality(checkin?.sleep_quality || 'НОРМА (6-7Ч)');
    setFactors(checkin?.factors || []);
    setNote(checkin?.note || '');
    setExpanded(!checkin);
    setErrorMsg('');
  }, [syncedKey]);

  const toggleFactor = (f: string) => {
    setFactors((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await window.monolith.upsertDailyCheckin({
        date: targetDate,
        mood,
        energy,
        focus_clarity: focusClarity,
        sleep_quality: sleepQuality,
        factors,
        note: note.trim(),
      });
      await onSaved();
      setSavedToast(true);
      setExpanded(false);
      window.setTimeout(() => setSavedToast(false), 2000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка сохранения чек-ина');
    } finally {
      setSaving(false);
    }
  };

  const avgSummary = useMemo(() => {
    if (!recentCheckins.length) return null;
    const avgM = (
      recentCheckins.reduce((a, b) => a + Number(b.mood || 3), 0) / recentCheckins.length
    ).toFixed(1);
    const avgE = (
      recentCheckins.reduce((a, b) => a + Number(b.energy || 3), 0) / recentCheckins.length
    ).toFixed(1);
    return { avgM, avgE, count: recentCheckins.length };
  }, [recentCheckins]);

  const moodLabel = MOOD_OPTIONS.find((m) => m.value === (checkin?.mood ?? mood))?.short || `${mood}/5`;
  const energyLabel =
    ENERGY_OPTIONS.find((en) => en.value === (checkin?.energy ?? energy))?.short || `${energy}/5`;

  return (
    <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
          <span className="font-mono text-[11px] font-semibold tracking-wider text-zinc-200 truncate">
            ЧЕК-ИН САМОЧУВСТВИЯ · {targetDate}
          </span>
          {savedToast && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#10B981]/15 border border-[#10B981]/40 font-mono text-[9px] text-[#10B981]">
              <Check className="w-2.5 h-2.5" /> СОХРАНЕНО
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {avgSummary && (
            <span className="hidden sm:inline font-mono text-[10px] text-zinc-500 tabular-nums">
              СР: НАСТР {avgSummary.avgM}/5 · ЭНЕРГ {avgSummary.avgE}/5
            </span>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] font-mono text-[10px] text-zinc-300"
          >
            {checkin ? (expanded ? 'СВЕРНУТЬ' : 'ИЗМЕНИТЬ') : expanded ? 'СКРЫТЬ' : 'ЗАПОЛНИТЬ'}
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {!expanded && checkin && (
        <div
          onClick={() => setExpanded(true)}
          className="cursor-pointer bg-[#09090B] border border-[#27272A] hover:border-[#3F3F46] rounded-[4px] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            <span className="px-2 py-0.5 rounded-[3px] bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] font-semibold">
              {moodLabel}
            </span>
            <span className="px-2 py-0.5 rounded-[3px] bg-[#121215] border border-[#27272A] text-zinc-200">
              {energyLabel}
            </span>
            <span className="px-2 py-0.5 rounded-[3px] bg-[#121215] border border-[#27272A] text-zinc-300">
              ФОКУС: {checkin.focus_clarity}
            </span>
            <span className="px-2 py-0.5 rounded-[3px] bg-[#121215] border border-[#27272A] text-zinc-400">
              СОН: {checkin.sleep_quality}
            </span>
          </div>
          {checkin.factors.length > 0 && (
            <div className="font-mono text-[10px] text-zinc-500 truncate max-w-full">
              {checkin.factors.join(' · ')}
            </div>
          )}
        </div>
      )}

      {expanded && (
        <form onSubmit={handleSave} className="space-y-3 pt-1">
          <div>
            <div className="font-mono text-[10px] text-zinc-400 mb-1.5">
              01 · КАК ТВОЕ СОСТОЯНИЕ СЕГОДНЯ?
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {MOOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMood(opt.value)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-[4px] border font-mono text-[10px] font-semibold transition-colors ${
                    mood === opt.value
                      ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                      : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.short}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="font-mono text-[10px] text-zinc-400 mb-1.5">
              02 · УРОВЕНЬ ЭНЕРГИИ И РЕСУРСА
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {ENERGY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setEnergy(opt.value)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-[4px] border font-mono text-[10px] font-semibold transition-colors ${
                    energy === opt.value
                      ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                      : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.short}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="font-mono text-[10px] text-zinc-400 mb-1.5">03 · ЯСНОСТЬ ФОКУСА</div>
              <div className="grid grid-cols-2 gap-1.5">
                {FOCUS_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFocusClarity(opt)}
                    className={`min-h-[36px] px-2 py-1 rounded-[4px] border font-mono text-[10px] font-semibold transition-colors ${
                      focusClarity === opt
                        ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                        : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] text-zinc-400 mb-1.5">04 · СОН НАКАНУНЕ</div>
              <div className="grid grid-cols-2 gap-1.5">
                {SLEEP_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSleepQuality(opt)}
                    className={`min-h-[36px] px-2 py-1 rounded-[4px] border font-mono text-[10px] font-semibold transition-colors ${
                      sleepQuality === opt
                        ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                        : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="font-mono text-[10px] text-zinc-400 mb-1.5">
              05 · ФАКТОРЫ ДНЯ (МОЖНО НЕСКОЛЬКО)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FACTOR_OPTIONS.map((f) => {
                const active = factors.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => toggleFactor(f)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-[4px] border font-mono text-[10px] transition-colors ${
                      active
                        ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981] font-semibold'
                        : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Короткая заметка о самочувствии (опционально)..."
              className="flex-1 bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-[#10B981]"
            />
            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] px-4 py-2 bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-zinc-950 font-mono text-xs font-bold rounded-[4px] shrink-0"
            >
              {saving ? 'СОХРАНЕНИЕ...' : checkin ? 'ОБНОВИТЬ ОТМЕТКУ' : 'ЗАФИКСИРОВАТЬ'}
            </button>
          </div>

          {errorMsg && (
            <div className="px-3 py-2 bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-[4px] font-mono text-[11px] text-[#EF4444]">
              {errorMsg}
            </div>
          )}
        </form>
      )}
    </div>
  );
};
