import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Edit2,
  Plus,
  Sparkles,
  Star,
  Target,
  Trash2,
} from 'lucide-react';
import type { SavingsAndDreamsSummary } from '../../types';
import { getTodayStr } from '../../utils/dates';
import { formatMoney, parseDecimalInput } from '../../utils/format';
import { DarkDatePicker } from '../common/DarkPickers';

interface SavingsDreamsPanelProps {
  data: SavingsAndDreamsSummary;
  currency: string;
  currentBalance: number;
  onRefresh: () => Promise<void>;
}

export const SavingsDreamsPanel: React.FC<SavingsDreamsPanelProps> = ({
  data,
  currency,
  currentBalance,
  onRefresh,
}) => {
  const [opType, setOpType] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  const [opAmount, setOpAmount] = useState('');
  const [opPurpose, setOpPurpose] = useState('');
  const [opDate, setOpDate] = useState(() => getTodayStr());
  const [deductFromBalance, setDeductFromBalance] = useState(true);
  const [opError, setOpError] = useState('');

  const [showDreamForm, setShowDreamForm] = useState(false);
  const [dreamTitle, setDreamTitle] = useState('');
  const [dreamTarget, setDreamTarget] = useState('');
  const [dreamDeadline, setDreamDeadline] = useState('');
  const [dreamNote, setDreamNote] = useState('');

  const [editingPrimary, setEditingPrimary] = useState(false);
  const [editDreamTitle, setEditDreamTitle] = useState('');
  const [editDreamTarget, setEditDreamTarget] = useState('');
  const [editDreamDeadline, setEditDreamDeadline] = useState('');
  const [editDreamNote, setEditDreamNote] = useState('');

  const [motivationText, setMotivationText] = useState('');
  const [motivating, setMotivating] = useState(false);

  const startEditPrimary = () => {
    if (!data.primaryDream) return;
    setEditDreamTitle(data.primaryDream.title);
    setEditDreamTarget(String(data.primaryDream.target_amount));
    setEditDreamDeadline(data.primaryDream.deadline || '');
    setEditDreamNote(data.primaryDream.motivation_note || '');
    setEditingPrimary(true);
  };

  const handleSaveEditPrimary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.primaryDream) return;
    const target = Number(editDreamTarget.replace(/\s+/g, '').replace(',', '.'));
    if (!editDreamTitle.trim() || !Number.isFinite(target) || target <= 0) return;
    try {
      await window.monolith.updateDream(data.primaryDream.id, {
        title: editDreamTitle.trim(),
        target_amount: parseDecimalInput(editDreamTarget),
        deadline: editDreamDeadline.trim(),
        motivation_note: editDreamNote.trim(),
      });
      setEditingPrimary(false);
      await onRefresh();
    } catch (err: any) {
      setOpError(err?.message || 'Ошибка сохранения цели');
    }
  };

  const handleCreateOp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpError('');
    const num = parseDecimalInput(opAmount);
    if (!Number.isFinite(num) || num <= 0) {
      setOpError('Введите корректную сумму больше 0.');
      return;
    }

    if (opType === 'DEPOSIT' && deductFromBalance && num > currentBalance + 0.001) {
      setOpError(
        `На балансе доступно ${formatMoney(currentBalance, currency)}. Сначала внесите доход выше или снимите «Из баланса».`
      );
      return;
    }

    try {
      await window.monolith.createSavingsOperation({
        date: opDate,
        type: opType,
        amount: num,
        purpose:
          opPurpose.trim() ||
          (opType === 'DEPOSIT' ? 'Отложено на мечту' : 'Списание из накоплений'),
        dream_id: data.primaryDream?.id ?? null,
        deduct_from_balance: opType === 'DEPOSIT' ? deductFromBalance : false,
      });
      setOpAmount('');
      setOpPurpose('');
      await onRefresh();
    } catch (err: any) {
      setOpError(err?.message || 'Ошибка операции по накоплениям');
    }
  };

  const handleCreateDream = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpError('');
    const target = parseDecimalInput(dreamTarget);
    if (!dreamTitle.trim() || !Number.isFinite(target) || target <= 0) {
      setOpError('Укажите название цели и сумму больше 0.');
      return;
    }
    try {
      await window.monolith.createDream({
        title: dreamTitle.trim(),
        target_amount: target,
        deadline: dreamDeadline,
        motivation_note: dreamNote.trim(),
        is_primary: true,
      });
      setDreamTitle('');
      setDreamTarget('');
      setDreamDeadline('');
      setDreamNote('');
      setShowDreamForm(false);
      await onRefresh();
    } catch (err: any) {
      setOpError(err?.message || 'Ошибка создания мечты');
    }
  };

  const handleMotivate = async () => {
    setMotivating(true);
    try {
      const res = await window.monolith.generateDreamMotivation(data.primaryDream?.id);
      setMotivationText(res.message);
    } finally {
      setMotivating(false);
    }
  };

  const previewAmount = parseDecimalInput(opAmount) || 0;
  const withdrawImpactPct =
    data.primaryDream && previewAmount > 0
      ? ((previewAmount / Math.max(1, data.primaryDream.target_amount)) * 100).toFixed(1)
      : null;
  const withdrawDelayDays =
    data.avgMonthlySavings > 0 && previewAmount > 0
      ? Math.round(previewAmount / (data.avgMonthlySavings / 30))
      : null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* Left 6: Savings Vault & Deductions */}
      <div className="xl:col-span-6 bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#27272A] pb-3">
          <div>
            <div className="font-mono text-[10px] tracking-wider text-zinc-500">
              ФОНД НАКОПЛЕНИЙ (ИЗ ДОХОДА НА МЕЧТУ)
            </div>
            <div className="font-mono text-2xl font-bold text-[#10B981] tabular-nums mt-0.5">
              {formatMoney(data.savingsTotal, currency)}
            </div>
            <div className="font-mono text-[10px] text-zinc-400 tabular-nums mt-0.5">
              ДОСТУПНО НА БАЛАНСЕ: <span className="text-zinc-200">{formatMoney(currentBalance, currency)}</span>
            </div>
          </div>
          <div className="text-right font-mono text-[11px] tabular-nums space-y-0.5">
            <div className="text-zinc-400">
              ВНЕСЕНО: <span className="text-[#10B981]">+{formatMoney(data.totalDeposited, currency)}</span>
            </div>
            <div className="text-zinc-400">
              СПИСАНО: <span className="text-[#EF4444]">-{formatMoney(data.totalWithdrawn, currency)}</span>
            </div>
          </div>
        </div>

        {/* Add / Deduct from savings form */}
        <form onSubmit={handleCreateOp} className="space-y-2.5">
          <div className="flex items-center gap-1 bg-[#09090B] border border-[#27272A] p-0.5 rounded-[4px]">
            <button
              type="button"
              onClick={() => setOpType('DEPOSIT')}
              className={`flex-1 py-1.5 font-mono text-xs font-semibold rounded-[3px] transition-colors ${
                opType === 'DEPOSIT'
                  ? 'bg-[#10B981] text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              + В НАКОПЛЕНИЯ
            </button>
            <button
              type="button"
              onClick={() => setOpType('WITHDRAW')}
              className={`flex-1 py-1.5 font-mono text-xs font-semibold rounded-[3px] transition-colors ${
                opType === 'WITHDRAW'
                  ? 'bg-[#EF4444] text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              - ВЫЧЕСТЬ НА ЧТО-ТО
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              inputMode="decimal"
              value={opAmount}
              onChange={(e) => setOpAmount(e.target.value)}
              placeholder={`Сумма (${currency})`}
              className="bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums focus:outline-none"
            />
            <input
              type="text"
              value={opPurpose}
              onChange={(e) => setOpPurpose(e.target.value)}
              placeholder={
                opType === 'DEPOSIT' ? 'Источник (напр. премия)' : 'На что списано (напр. ноутбук)'
              }
              className="sm:col-span-2 bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-2 text-xs text-zinc-100 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <DarkDatePicker value={opDate} onChange={setOpDate} />
              {opType === 'DEPOSIT' && (
                <label
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 cursor-pointer select-none"
                  title="Вычесть из основного баланса без штрафа по дневному лимиту"
                >
                  <input
                    type="checkbox"
                    checked={deductFromBalance}
                    onChange={(e) => {
                      setDeductFromBalance(e.target.checked);
                      if (opError) setOpError('');
                    }}
                    className="accent-[#10B981]"
                  />
                  Из баланса (инвест/мечта)
                </label>
              )}
            </div>

            <button
              type="submit"
              className={`px-4 py-1.5 font-mono text-xs font-bold rounded-[4px] transition-colors ${
                opType === 'DEPOSIT'
                  ? 'bg-[#10B981] hover:bg-[#059669] text-zinc-950'
                  : 'bg-[#EF4444] hover:bg-[#dc2626] text-zinc-950'
              }`}
            >
              {opType === 'DEPOSIT' ? 'ОТЛОЖИТЬ' : 'ВЫЧЕСТЬ'}
            </button>
          </div>

          {opError && (
            <div className="px-3 py-2 bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-[4px] font-mono text-[11px] text-[#EF4444]">
              {opError}
            </div>
          )}

          {opType === 'WITHDRAW' && previewAmount > 0 && data.primaryDream && (
            <div className="px-3 py-2 bg-[#EF4444]/10 border border-[#EF4444]/40 rounded-[4px] font-mono text-[11px] text-[#EF4444]">
              ЦЕНА ВЫЧЕТА: -{withdrawImpactPct}% от мечты «{data.primaryDream.title}»
              {withdrawDelayDays !== null && ` (отсрочка ~+${withdrawDelayDays} дн.)`}
            </div>
          )}
        </form>

        {/* Savings history */}
        <div className="border-t border-[#27272A] pt-3 space-y-2">
          <div className="font-mono text-[10px] text-zinc-500">
            ИСТОРИЯ ОПЕРАЦИЙ ПО НАКОПЛЕНИЯМ ({data.operations.length})
          </div>
          <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
            {data.operations.length === 0 ? (
              <div className="py-5 text-center font-mono text-[11px] text-zinc-600">
                ОПЕРАЦИЙ ПО НАКОПЛЕНИЯМ ПОКА НЕТ
              </div>
            ) : (
              data.operations.map((op) => {
              const isDep = op.type === 'DEPOSIT';
              return (
                <div
                  key={op.id}
                  className="px-2.5 py-2 bg-[#09090B] border border-[#27272A] rounded-[4px] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isDep ? (
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-zinc-200 truncate">{op.purpose}</div>
                      <div className="font-mono text-[10px] text-zinc-500 tabular-nums">
                        {op.date}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        isDep ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {isDep ? '+' : '-'}
                      {formatMoney(op.amount, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await window.monolith.deleteSavingsOperation(op.id);
                        await onRefresh();
                      }}
                      className="text-zinc-600 hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>
      </div>

      {/* Right 6: Dreams & Motivation Engine */}
      <div className="xl:col-span-6 bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-4">
        <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#10B981]" />
            <span className="font-mono text-xs font-semibold tracking-wider text-zinc-100">
              МЕЧТА И МОТИВАЦИЯ К ЦЕЛИ
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowDreamForm(!showDreamForm)}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-[#10B981]"
          >
            <Plus className="w-3 h-3" />
            ДОБАВИТЬ МЕЧТУ
          </button>
        </div>

        {/* Add Dream Form */}
        {showDreamForm && (
          <form
            onSubmit={handleCreateDream}
            className="p-3 bg-[#09090B] border border-[#27272A] rounded-[4px] space-y-2.5"
          >
            <div className="font-mono text-[10px] text-zinc-400">НОВАЯ МЕЧТА / ЦЕЛЬ:</div>
            <input
              type="text"
              value={dreamTitle}
              onChange={(e) => setDreamTitle(e.target.value)}
              placeholder="Название мечты (напр. Квартира / Свое дело / Поездка)..."
              className="w-full bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 text-xs text-zinc-100 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="1"
                step="0.01"
                value={dreamTarget}
                onChange={(e) => setDreamTarget(e.target.value)}
                placeholder={`Цена мечты (${currency})`}
                className="bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 font-mono text-xs text-zinc-100 tabular-nums"
              />
              <DarkDatePicker
                value={dreamDeadline || getTodayStr()}
                onChange={setDreamDeadline}
                align="right"
              />
            </div>
            <textarea
              rows={2}
              value={dreamNote}
              onChange={(e) => setDreamNote(e.target.value)}
              placeholder="Зачем вам эта мечта? (Ваш личный мотивационный якорь)..."
              className="w-full bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 text-xs text-zinc-100 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDreamForm(false)}
                className="px-3 py-1.5 bg-[#121215] border border-[#27272A] font-mono text-[11px] text-zinc-400 rounded-[3px]"
              >
                ОТМЕНА
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-[#10B981] text-zinc-950 font-mono text-[11px] font-bold rounded-[3px]"
              >
                СОХРАНИТЬ МЕЧТУ
              </button>
            </div>
          </form>
        )}

        {/* Primary Dream Motivation Card */}
        {data.primaryDream ? (
          <div className="bg-[#09090B] border border-[#10B981]/40 rounded-[4px] p-4 space-y-3">
            {editingPrimary ? (
              <form onSubmit={handleSaveEditPrimary} className="space-y-2.5">
                <div className="font-mono text-[10px] text-[#10B981]">
                  РЕДАКТИРОВАНИЕ ГЛАВНОЙ ЦЕЛИ
                </div>
                <input
                  type="text"
                  value={editDreamTitle}
                  onChange={(e) => setEditDreamTitle(e.target.value)}
                  placeholder="Название цели..."
                  className="w-full bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 text-xs text-zinc-100"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editDreamTarget}
                    onChange={(e) => setEditDreamTarget(e.target.value)}
                    placeholder={`Сумма (${currency})`}
                    className="bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 font-mono text-xs text-zinc-100 tabular-nums"
                  />
                  <DarkDatePicker
                    value={editDreamDeadline || getTodayStr()}
                    onChange={setEditDreamDeadline}
                    align="right"
                  />
                </div>
                <textarea
                  rows={2}
                  value={editDreamNote}
                  onChange={(e) => setEditDreamNote(e.target.value)}
                  placeholder="Мотивационный якорь..."
                  className="w-full bg-[#121215] border border-[#27272A] rounded-[4px] px-3 py-1.5 text-xs text-zinc-100"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPrimary(false)}
                    className="px-3 py-1 bg-[#121215] border border-[#27272A] font-mono text-[10px] text-zinc-400 rounded-[3px]"
                  >
                    ОТМЕНА
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1 bg-[#10B981] text-zinc-950 font-mono text-[10px] font-bold rounded-[3px]"
                  >
                    СОХРАНИТЬ
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-[10px] text-[#10B981] mb-0.5">
                      ГЛАВНАЯ ЦЕЛЬ {data.primaryDream.deadline ? `· СРОК: ${data.primaryDream.deadline}` : ''}
                    </div>
                    <h4 className="text-base font-semibold text-zinc-100">
                      {data.primaryDream.title}
                    </h4>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="font-mono text-lg font-bold text-[#10B981] tabular-nums">
                      {data.primaryProgressPct}%
                    </div>
                    <button
                      type="button"
                      onClick={startEditPrimary}
                      className="p-1 text-zinc-500 hover:text-zinc-200"
                      title="Редактировать цель"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="h-2 bg-[#18181B] rounded-[2px] overflow-hidden">
                    <div
                      className="h-full bg-[#10B981] transition-all"
                      style={{ width: `${data.primaryProgressPct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between font-mono text-[11px] text-zinc-400 tabular-nums">
                    <span>
                      НАКОПЛЕНО: <strong className="text-zinc-100">{formatMoney(data.savingsTotal, currency)}</strong>
                    </span>
                    <span>
                      ОСТАЛОСЬ: <strong className="text-zinc-100">{formatMoney(data.primaryRemainingAmount, currency)}</strong>
                    </span>
                    <span>
                      ЦЕЛЬ: {formatMoney(data.primaryDream.target_amount, currency)}
                    </span>
                  </div>
                </div>

                {/* Motivation metrics & waste impact */}
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[10px] tabular-nums">
                  <div className="p-2 bg-[#121215] border border-[#27272A] rounded-[3px]">
                    <div className="text-zinc-500">ПРОГНОЗ ДОСТИЖЕНИЯ</div>
                    <div className="text-zinc-200 font-semibold mt-0.5">
                      {data.estimatedMonthsLeft === 0
                        ? 'СУММА СОБРАНА'
                        : data.estimatedMonthsLeft !== null
                        ? `~${data.estimatedMonthsLeft} МЕС. (${formatMoney(data.avgMonthlySavings, currency)}/МЕС)`
                        : 'ПОПОЛНИТЕ РЕЗЕРВ'}
                    </div>
                  </div>
                  <div className="p-2 bg-[#121215] border border-[#27272A] rounded-[3px]">
                    <div className="text-zinc-500">СДВИГ ИЗ-ЗА WASTE (30Д)</div>
                    <div className="text-[#EF4444] font-semibold mt-0.5">
                      {data.wasteLast30d > 0
                        ? `+${data.wasteDelayDays} ДН. (${formatMoney(data.wasteLast30d, currency)})`
                        : '0 ДН. · ЧИСТО'}
                    </div>
                  </div>
                </div>

                {data.primaryDream.motivation_note && (
                  <div className="p-2.5 bg-[#121215] border-l-2 border-[#10B981] text-xs text-zinc-300 leading-relaxed">
                    {data.primaryDream.motivation_note}
                  </div>
                )}

                {motivationText && (
                  <div className="p-3 bg-[#121215] border border-[#10B981]/30 rounded-[4px] text-xs text-zinc-200 leading-relaxed">
                    {motivationText}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={motivating}
                    onClick={handleMotivate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[11px] text-[#10B981]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {motivating ? 'РАСЧЕТ...' : 'МОТИВАЦИЯ ПО ЦИФРАМ'}
                  </button>

                  {data.savingsTotal >= data.primaryDream.target_amount && (
                    <button
                      type="button"
                      onClick={async () => {
                        await window.monolith.fulfillDream(data.primaryDream!.id);
                        await onRefresh();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10B981] text-zinc-950 font-mono text-[11px] font-bold rounded-[3px]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      РЕАЛИЗОВАТЬ МЕЧТУ
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="py-8 text-center space-y-2.5">
            <div className="font-mono text-xs text-zinc-600">
              МЕЧТЫ И ЦЕЛИ ЕЩЕ НЕ ДОБАВЛЕНЫ
            </div>
            <button
              type="button"
              onClick={() => setShowDreamForm(true)}
              className="px-3 py-1.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-[#10B981]"
            >
              + СОЗДАТЬ ГЛАВНУЮ ЦЕЛЬ
            </button>
          </div>
        )}

        {/* All Dreams list */}
        {data.dreams.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="font-mono text-[10px] text-zinc-500">СПИСОК ЦЕЛЕЙ ({data.dreams.length})</div>
            {data.dreams.map((d) => {
              const p = Math.min(100, Math.round((data.savingsTotal / Math.max(1, d.target_amount)) * 100));
              return (
                <div
                  key={d.id}
                  className={`px-3 py-2 rounded-[4px] border flex items-center justify-between gap-2 text-xs ${
                    d.achieved
                      ? 'bg-[#10B981]/10 border-[#10B981]/40'
                      : d.is_primary
                      ? 'bg-[#18181B] border-zinc-600'
                      : 'bg-[#09090B] border-[#27272A]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-zinc-200 truncate">{d.title}</span>
                      {d.achieved === 1 && (
                        <span className="font-mono text-[9px] px-1.5 py-0.5 bg-[#10B981]/20 text-[#10B981] rounded-[2px]">
                          РЕАЛИЗОВАНО
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-500 tabular-nums">
                      {formatMoney(d.target_amount, currency)} · {d.achieved ? '100%' : `${p}%`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {d.achieved === 0 && d.is_primary === 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await window.monolith.setPrimaryDream(d.id);
                          await onRefresh();
                        }}
                        className="p-1 text-zinc-400 hover:text-[#10B981]"
                        title="Сделать главной целью"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await window.monolith.deleteDream(d.id);
                        await onRefresh();
                      }}
                      className="p-1 text-zinc-600 hover:text-[#EF4444]"
                      title="Удалить мечту"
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
  );
};
