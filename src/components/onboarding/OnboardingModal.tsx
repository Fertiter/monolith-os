import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Cpu, LayoutGrid, ShieldAlert, Target, Wallet } from 'lucide-react';
import type { AppSettings, Dream } from '../../types';
import { DarkTimeWheelPicker } from '../common/DarkTimeWheelPicker';

interface OnboardingModalProps {
  open: boolean;
  settings: AppSettings;
  primaryDream: Dream | null;
  onComplete: (payload: {
    user_name: string;
    user_age: number;
    user_occupation: string;
    wake_time: string;
    sleep_time: string;
    currency_symbol: string;
    daily_spend_limit: number;
    starting_balance: number;
    dreamTitle?: string;
    dreamTarget?: number;
    dreamNote?: string;
    initialSavings?: number;
  }) => Promise<void>;
  onJumpToSync?: () => Promise<void>;
}

const TOUR_CARDS = [
  {
    icon: LayoutGrid,
    title: '01 · МАТРИЦА ДИСЦИПЛИНЫ',
    desc: 'Годовое окно от выбранной даты и таблица ежедневных задач за месяц по ячейкам. День засчитывается идеальным при ≥80% закрытых слотов, 0 срывов и соблюдении дневного лимита.',
  },
  {
    icon: Cpu,
    title: '02 · РАСПИСАНИЕ И LOCK-IN',
    desc: 'Таймлайн 05:00–23:59, графики занятости по дню/неделе/месяцу и полноэкранный режим фокуса. В жестком режиме просроченные слоты автоматически фиксируются как ПРОВАЛ.',
  },
  {
    icon: ShieldAlert,
    title: '03 · ПРИВЫЧКИ И ИСКОРЕНЕНИЕ',
    desc: 'Отдельный план выбора и создания привычек: созидательные серии и таймер чистоты по вредным паттернам (3Д → 7Д → 21Д → 90Д → 180Д) с контр-действием и картой уязвимости.',
  },
  {
    icon: Wallet,
    title: '04 · КАПИТАЛ, ЦЕЛЬ И ИИ (Ctrl+K)',
    desc: 'Учет доходов/расходов, подсветка мусорных трат (WASTE), фонд накоплений с вычетами на покупки, трекер вашей Главной цели и поведенческий анализ через ИИ.',
  },
];

function parseFlexNum(raw: string): number {
  const normalized = raw.replace(/\s+/g, '').replace(',', '.');
  if (!normalized) return NaN;
  return Number(normalized);
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  settings,
  primaryDream,
  onComplete,
  onJumpToSync,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(settings.user_name || '');
  const [age, setAge] = useState(String(settings.user_age || 25));
  const [occupation, setOccupation] = useState(settings.user_occupation || '');
  const [wakeTime, setWakeTime] = useState(settings.wake_time || '06:30');
  const [sleepTime, setSleepTime] = useState(settings.sleep_time || '23:30');
  const [currency, setCurrency] = useState(settings.currency_symbol || 'BYN');
  const [startingBalance, setStartingBalance] = useState(
    String(Number.isFinite(settings.starting_balance) ? settings.starting_balance : 0)
  );
  const [dailyLimit, setDailyLimit] = useState(String(settings.daily_spend_limit || 85));

  const [dreamTitle, setDreamTitle] = useState(primaryDream?.title || '');
  const [dreamTarget, setDreamTarget] = useState(
    primaryDream?.target_amount ? String(primaryDream.target_amount) : ''
  );
  const [initialSavings, setInitialSavings] = useState('');
  const [dreamNote, setDreamNote] = useState(primaryDream?.motivation_note || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setStep(1);
    setErrorMsg('');
    setName(settings.user_name || '');
    setAge(String(settings.user_age || 25));
    setOccupation(settings.user_occupation || '');
    setWakeTime(settings.wake_time || '06:30');
    setSleepTime(settings.sleep_time || '23:30');
    setCurrency(settings.currency_symbol || 'BYN');
    setStartingBalance(
      String(Number.isFinite(settings.starting_balance) ? settings.starting_balance : 0)
    );
    setDailyLimit(String(settings.daily_spend_limit || 85));
    setDreamTitle(primaryDream?.title || '');
    setDreamTarget(primaryDream?.target_amount ? String(primaryDream.target_amount) : '');
    setInitialSavings('');
    setDreamNote(primaryDream?.motivation_note || '');
  }, [open, settings, primaryDream]);

  if (!open) return null;

  const handleFinish = async () => {
    setErrorMsg('');
    const parsedTarget = parseFlexNum(dreamTarget);
    const parsedLimit = parseFlexNum(dailyLimit);
    const parsedStartBal = parseFlexNum(startingBalance);
    const parsedInitSav = parseFlexNum(initialSavings);

    if (dreamTitle.trim() && (!Number.isFinite(parsedTarget) || parsedTarget <= 0)) {
      setErrorMsg('Укажите целевую сумму больше 0, чтобы цель сохранилась в Личном банке.');
      return;
    }
    if (!dreamTitle.trim() && Number.isFinite(parsedTarget) && parsedTarget > 0) {
      setErrorMsg('Укажите название вашей цели рядом с суммой.');
      return;
    }

    setSubmitting(true);
    try {
      await onComplete({
        user_name: name.trim() || 'Оператор',
        user_age: Math.max(12, Math.min(100, Math.round(parseFlexNum(age)) || 25)),
        user_occupation: occupation.trim() || 'Личная эффективность',
        wake_time: wakeTime.trim() || '06:30',
        sleep_time: sleepTime.trim() || '23:30',
        currency_symbol: currency,
        daily_spend_limit:
          Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 85,
        starting_balance: Number.isFinite(parsedStartBal) ? parsedStartBal : 0,
        dreamTitle: dreamTitle.trim() || undefined,
        dreamTarget:
          Number.isFinite(parsedTarget) && parsedTarget > 0 ? parsedTarget : undefined,
        dreamNote: dreamNote.trim() || undefined,
        initialSavings:
          Number.isFinite(parsedInitSav) && parsedInitSav > 0 ? parsedInitSav : undefined,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ошибка сохранения стартового профиля.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#09090B]/95 flex items-center justify-center p-3 md:p-4">
      <div className="w-full max-w-2xl max-h-[90dvh] bg-[#121215] border border-[#27272A] rounded-[6px] flex flex-col overflow-hidden shadow-2xl">
        {/* Top progress bar */}
        <div className="px-4 md:px-5 py-3.5 bg-[#09090B] border-b border-[#27272A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-2.5 h-2.5 bg-[#10B981] rounded-[2px]" />
            <span className="font-mono text-xs font-semibold tracking-widest text-zinc-100">
              MONOLITH // ПЕРВИЧНАЯ НАСТРОЙКА И ЭКСКУРС
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[10px]">
            {[1, 2, 3].map((s) => (
              <span
                key={s}
                className={`px-2 py-0.5 rounded-[2px] border ${
                  step === s
                    ? 'bg-[#10B981] border-[#10B981] text-zinc-950 font-bold'
                    : step > s
                    ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                    : 'bg-[#121215] border-[#27272A] text-zinc-500'
                }`}
              >
                0{s}
              </span>
            ))}
          </div>
        </div>

        <div className="p-4 md:p-6 space-y-5 overflow-y-auto flex-1">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-100">
                  Чистый профиль оператора
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Система создается с нуля без чужих записей. Эти параметры запрашиваются один раз при первом входе.
                </p>
                {onJumpToSync && (
                  <button
                    type="button"
                    onClick={() => void onJumpToSync()}
                    className="mt-2.5 w-full sm:w-auto px-3 py-1.5 bg-[#10B981]/10 hover:bg-[#10B981]/20 border border-[#10B981]/40 rounded-[4px] font-mono text-[11px] text-[#10B981] text-left"
                  >
                    Уже настроено на ПК? → Подключить Telegram QR и скачать данные
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                    ИМЯ
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Как к вам обращаться..."
                    className="w-full bg-[#09090B] border border-[#27272A] focus:border-[#10B981] rounded-[4px] px-3 py-2 text-xs text-zinc-100 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                    ВОЗРАСТ
                  </label>
                  <input
                    type="number"
                    min="12"
                    max="99"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] focus:border-[#10B981] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                  РОД ДЕЯТЕЛЬНОСТИ / ОСНОВНОЙ ФОКУС
                </label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder="Напр.: Разработчик ПО, Предприниматель, Студент..."
                  className="w-full bg-[#09090B] border border-[#27272A] focus:border-[#10B981] rounded-[4px] px-3 py-2 text-xs text-zinc-100 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                    ЦЕЛЕВОЙ ПОДЪЕМ
                  </label>
                  <DarkTimeWheelPicker
                    value={wakeTime}
                    onChange={setWakeTime}
                    minHour={0}
                    maxHour={23}
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                    ЦЕЛЕВОЙ ОТБОЙ
                  </label>
                  <DarkTimeWheelPicker
                    value={sleepTime}
                    onChange={setSleepTime}
                    minHour={0}
                    maxHour={23}
                    align="right"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-100">
                  Краткий экскурс по модулям MONOLITH
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Система объединяет время, привычки и финансы в единый объективный контур контроля.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TOUR_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="p-3.5 bg-[#09090B] border border-[#27272A] rounded-[4px] space-y-1.5"
                    >
                      <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-[#10B981]">
                        <Icon className="w-3.5 h-3.5" />
                        <span>{card.title}</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">{card.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-100">
                  Капитал, лимит и главная Цель для Банка
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Все данные сразу перенесутся в «Личный банк» и трекер вашей Мечты. При необходимости цель можно дополнить позже.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                    ВАЛЮТА СИСТЕМЫ
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100"
                  >
                    <option value="BYN">BYN — Белорусский рубль</option>
                    <option value="Br">Br — Белорусский рубль</option>
                    <option value="₽">₽ — Российский рубль</option>
                    <option value="$">$ — USD</option>
                    <option value="€">€ — EUR</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                    СТАРТОВЫЙ БАЛАНС ({currency})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={startingBalance}
                    onChange={(e) => setStartingBalance(e.target.value)}
                    placeholder="0"
                    className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] text-zinc-400 mb-1">
                    ДНЕВНОЙ ЛИМИТ ({currency})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(e.target.value)}
                    placeholder="85"
                    className="w-full bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-[#09090B] border border-[#10B981]/40 rounded-[4px] space-y-2.5">
                <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-[#10B981]">
                  <Target className="w-3.5 h-3.5" />
                  ГЛАВНАЯ МЕЧТА / ЦЕЛЬ (ПЕРЕНОСИТСЯ В БАНК)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={dreamTitle}
                    onChange={(e) => {
                      setDreamTitle(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="Название цели (напр. Ноутбук, авто, резерв)..."
                    className="sm:col-span-2 bg-[#121215] border border-[#27272A] focus:border-[#10B981] rounded-[4px] px-3 py-1.5 text-xs text-zinc-100 focus:outline-none"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={dreamTarget}
                    onChange={(e) => {
                      setDreamTarget(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder={`Нужная сумма (${currency})`}
                    className="bg-[#121215] border border-[#27272A] focus:border-[#10B981] rounded-[4px] px-3 py-1.5 font-mono text-xs text-zinc-100 tabular-nums focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={dreamNote}
                    onChange={(e) => setDreamNote(e.target.value)}
                    placeholder="Почему это важно (личный якорь мотивации)..."
                    className="sm:col-span-2 bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 text-xs text-zinc-100 focus:outline-none"
                  />
                  {!primaryDream && (
                    <input
                      type="text"
                      inputMode="decimal"
                      value={initialSavings}
                      onChange={(e) => setInitialSavings(e.target.value)}
                      placeholder={`Уже отложено (${currency})`}
                      className="bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 font-mono text-xs text-zinc-100 tabular-nums focus:outline-none"
                    />
                  )}
                </div>
              </div>

              {errorMsg && (
                <div className="px-3 py-2 bg-[#EF4444]/15 border border-[#EF4444] rounded-[4px] font-mono text-[11px] text-[#EF4444]">
                  {errorMsg}
                </div>
              )}
            </div>
          )}

          {/* Navigation buttons */}
          <div className="pt-2 border-t border-[#27272A] flex items-center justify-between">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-4 py-2 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] font-mono text-xs text-zinc-300"
              >
                НАЗАД
              </button>
            ) : (
              <span className="font-mono text-[10px] text-zinc-500">
                ПОКАЗЫВАЕТСЯ ТОЛЬКО ПРИ 1-М ВХОДЕ
              </span>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
              >
                ДАЛЕЕ
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinish}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
              >
                <Check className="w-3.5 h-3.5" />
                {submitting ? 'АКТИВАЦИЯ...' : 'АКТИВИРОВАТЬ СИСТЕМУ'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
