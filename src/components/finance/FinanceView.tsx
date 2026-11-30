import React, { useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import type {
  FinanceSummary,
  NecessityTag,
  SavingsAndDreamsSummary,
  Transaction,
  TransactionType,
} from '../../types';
import { getTodayStr } from '../../utils/dates';
import { formatMoney, parseDecimalInput } from '../../utils/format';
import { FinanceCharts } from './FinanceCharts';
import { SavingsDreamsPanel } from './SavingsDreamsPanel';
import { DarkDatePicker } from '../common/DarkPickers';

interface FinanceViewProps {
  summary: FinanceSummary;
  dreamsSummary: SavingsAndDreamsSummary;
  transactions: Transaction[];
  currency: string;
  rangeDays: number;
  onChangeRangeDays: (d: number) => void;
  onRefresh: () => Promise<void>;
}

const EXPENSE_CATEGORIES = [
  'Еда',
  'Инвестиции/Обучение',
  'Базовые нужды',
  'Импульсивные траты',
  'Развлечения',
];

const INCOME_CATEGORIES = ['Доход/Зарплата', 'Фриланс/Проекты', 'Инвест-доход'];

const TAG_LABELS: Record<NecessityTag, string> = {
  ESSENTIAL: 'БАЗОВАЯ',
  WASTE: 'WASTE / МУСОР',
  INVESTMENT: 'ИНВЕСТ',
  INCOME: 'ДОХОД',
};

export const FinanceView: React.FC<FinanceViewProps> = ({
  summary,
  dreamsSummary,
  transactions,
  currency,
  rangeDays,
  onChangeRangeDays,
  onRefresh,
}) => {
  const [txType, setTxType] = useState<TransactionType>('INCOME');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Доход/Зарплата');
  const [necessity, setNecessity] = useState<NecessityTag>('INCOME');
  const [description, setDescription] = useState('');
  const [txDate, setTxDate] = useState(() => getTodayStr());

  const [filterNecessity, setFilterNecessity] = useState<'ALL' | NecessityTag>('ALL');
  const [search, setSearch] = useState('');

  const handleTypeSwitch = (next: TransactionType) => {
    setTxType(next);
    if (next === 'INCOME') {
      setCategory('Доход/Зарплата');
      setNecessity('INCOME');
    } else {
      setCategory('Еда');
      setNecessity('ESSENTIAL');
    }
  };

  const handleCategoryChange = (cat: string) => {
    setCategory(cat);
    if (txType === 'EXPENSE') {
      if (cat === 'Импульсивные траты' || cat === 'Развлечения') {
        setNecessity('WASTE');
      } else if (cat === 'Инвестиции/Обучение') {
        setNecessity('INVESTMENT');
      } else {
        setNecessity('ESSENTIAL');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseDecimalInput(amount);
    if (!Number.isFinite(num) || num <= 0) return;

    await window.monolith.createTransaction({
      date: txDate,
      type: txType,
      amount: num,
      category,
      necessity: txType === 'INCOME' ? 'INCOME' : necessity,
      description: description.trim() || category,
    });
    setAmount('');
    setDescription('');
    await onRefresh();
  };

  const handleDelete = async (id: number) => {
    await window.monolith.deleteTransaction(id);
    await onRefresh();
  };

  const limitRatio =
    summary.dailyLimit > 0 ? summary.todayExpense / summary.dailyLimit : 0;
  const isOverLimit = summary.todayExpense > summary.dailyLimit;
  const isNearLimit = !isOverLimit && limitRatio >= 0.85;

  const filteredTx = transactions.filter((t) => {
    if (filterNecessity !== 'ALL' && t.necessity !== filterNecessity) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.date.includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {(isOverLimit || isNearLimit) && (
        <div
          className={`px-4 py-2.5 rounded-[4px] border flex items-center justify-between font-mono text-xs ${
            isOverLimit
              ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]'
              : 'bg-amber-500/10 border-amber-500/50 text-amber-400'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {isOverLimit
                ? `ДНЕВНОЙ ЛИМИТ ПРЕВЫШЕН: ${formatMoney(summary.todayExpense, currency)} / ${formatMoney(summary.dailyLimit, currency)}. ДЕНЬ ЗАФИКСИРОВАН КАК ПРОВАЛЕННЫЙ.`
                : `ВНИМАНИЕ: ИЗРАСХОДОВАНО ${Math.round(limitRatio * 100)}% ДНЕВНОГО ЛИМИТА (ОСТАТОК ${formatMoney(summary.dailyLimit - summary.todayExpense, currency)}).`}
            </span>
          </div>
        </div>
      )}

      {/* Top 4 KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] tracking-wider text-zinc-500 mb-1">
            БАЛАНС (ТЕКУЩИЙ КАПИТАЛ)
          </div>
          <div className="font-mono text-2xl font-bold text-zinc-100 tabular-nums">
            {formatMoney(summary.balance, currency)}
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1 tabular-nums">
            ДОХОД ЗА МЕСЯЦ: +{formatMoney(summary.monthIncome, currency)}
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] tracking-wider text-zinc-500">
              ДНЕВНОЙ ЛИМИТ
            </span>
            <span
              className={`font-mono text-[10px] tabular-nums ${
                isOverLimit ? 'text-[#EF4444]' : isNearLimit ? 'text-amber-400' : 'text-[#10B981]'
              }`}
            >
              {Math.round(limitRatio * 100)}%
            </span>
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums">
            <span className={isOverLimit ? 'text-[#EF4444]' : 'text-zinc-100'}>
              {formatMoney(summary.todayExpense, currency)}
            </span>
            <span className="text-sm text-zinc-500 font-normal">
              {' '}
              / {formatMoney(summary.dailyLimit, currency)}
            </span>
          </div>
          <div className="h-1 bg-[#18181B] rounded-[1px] overflow-hidden mt-2">
            <div
              className={`h-full ${
                isOverLimit ? 'bg-[#EF4444]' : isNearLimit ? 'bg-amber-500' : 'bg-[#10B981]'
              }`}
              style={{ width: `${Math.min(100, Math.round(limitRatio * 100))}%` }}
            />
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] tracking-wider text-zinc-500 mb-1">
            СРЕДНИЙ РАСХОД (BURN RATE)
          </div>
          <div className="font-mono text-2xl font-bold text-zinc-100 tabular-nums">
            {formatMoney(summary.burnRate30d, currency)}
            <span className="text-xs text-zinc-500 font-normal"> / ДЕНЬ</span>
          </div>
          <div className="font-mono text-[10px] text-[#EF4444] mt-1 tabular-nums">
            МУСОРНЫЕ ТРАТЫ (МЕС): {formatMoney(summary.monthWaste, currency)}
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] tracking-wider text-zinc-500 mb-1">
            НОРМА НАКОПЛЕНИЙ (SAVINGS)
          </div>
          <div
            className={`font-mono text-2xl font-bold tabular-nums ${
              summary.savingsRateMonth >= 25
                ? 'text-[#10B981]'
                : summary.savingsRateMonth < 0
                ? 'text-[#EF4444]'
                : 'text-zinc-100'
            }`}
          >
            {summary.savingsRateMonth}%
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1 tabular-nums truncate">
            {dreamsSummary.primaryDream
              ? `ЦЕЛЬ: ${dreamsSummary.primaryDream.title} (${dreamsSummary.primaryProgressPct}%)`
              : `РАСХОД ЗА МЕСЯЦ: ${formatMoney(summary.monthExpense, currency)}`}
          </div>
        </div>
      </div>

      {/* Step 1: Full Ledger Entry (Income / Expenses FIRST, before Dream allocation) */}
      <form
        onSubmit={handleSubmit}
        className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 bg-[#09090B] border border-[#27272A] p-0.5 rounded-[4px]">
              <button
                type="button"
                onClick={() => handleTypeSwitch('INCOME')}
                className={`px-3 py-1 font-mono text-xs font-semibold rounded-[3px] transition-colors ${
                  txType === 'INCOME'
                    ? 'bg-[#10B981] text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                + ДОХОД
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('EXPENSE')}
                className={`px-3 py-1 font-mono text-xs font-semibold rounded-[3px] transition-colors ${
                  txType === 'EXPENSE'
                    ? 'bg-[#EF4444] text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                - РАСХОД
              </button>
            </div>
            <span className="font-mono text-[10px] text-zinc-500">
              СНАЧАЛА ВНОСИТЕ ДОХОД/РАСХОД В ОТЧЕТ · ИНВЕСТИЦИИ НЕ ЖГУТ ДНЕВНОЙ ЛИМИТ
            </span>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[10px]">
            <span className="text-zinc-500">ПЕРИОД ГРАФИКА:</span>
            {[30, 90, 365].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeRangeDays(d)}
                className={`px-2 py-1 rounded-[2px] border ${
                  rangeDays === d
                    ? 'bg-[#18181B] border-zinc-500 text-zinc-100'
                    : 'bg-[#09090B] border-[#27272A] text-zinc-500'
                }`}
              >
                {d}Д
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`Сумма (${currency})`}
            className="bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none tabular-nums"
          />

          <select
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className="bg-[#09090B] border border-[#27272A] rounded-[4px] px-2.5 py-2 text-xs text-zinc-100"
          >
            {(txType === 'EXPENSE' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {txType === 'EXPENSE' ? (
            <div className="flex items-center gap-1 bg-[#09090B] border border-[#27272A] p-0.5 rounded-[4px]">
              {(['ESSENTIAL', 'INVESTMENT', 'WASTE'] as NecessityTag[]).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setNecessity(tag)}
                  title={
                    tag === 'INVESTMENT'
                      ? 'Инвестиции и обучение не проваливают дневной лимит трат'
                      : undefined
                  }
                  className={`flex-1 py-1.5 font-mono text-[10px] font-semibold rounded-[2px] ${
                    necessity === tag
                      ? tag === 'WASTE'
                        ? 'bg-[#EF4444] text-zinc-950'
                        : tag === 'INVESTMENT'
                        ? 'bg-[#10B981] text-zinc-950'
                        : 'bg-zinc-200 text-zinc-950'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {tag === 'INVESTMENT' ? 'ИНВЕСТ' : tag === 'WASTE' ? 'WASTE' : 'БАЗА'}
                </button>
              ))}
            </div>
          ) : (
            <div className="bg-[#09090B] border border-[#27272A] rounded-[4px] px-3 py-2 font-mono text-[11px] text-[#10B981] flex items-center">
              МЕТКА: ДОХОД
            </div>
          )}

          <DarkDatePicker value={txDate} onChange={setTxDate} />

          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Комментарий..."
            className="bg-[#09090B] border border-[#27272A] focus:border-zinc-500 rounded-[4px] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
          />

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
          >
            <Plus className="w-3.5 h-3.5" />
            ЗАПИСАТЬ
          </button>
        </div>
      </form>

      {/* Step 2: Allocate from Income/Balance into Savings Vault & Dreams */}
      <SavingsDreamsPanel
        data={dreamsSummary}
        currency={currency}
        currentBalance={summary.balance}
        onRefresh={onRefresh}
      />

      {/* Charts */}
      <FinanceCharts summary={summary} currency={currency} />

      {/* Transactions Ledger */}
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-xs font-semibold tracking-wider text-zinc-200">
            РЕЕСТР ТРАНЗАКЦИЙ ({filteredTx.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'WASTE', 'ESSENTIAL', 'INVESTMENT', 'INCOME'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilterNecessity(f)}
                className={`px-2 py-1 font-mono text-[10px] rounded-[2px] border ${
                  filterNecessity === f
                    ? f === 'WASTE'
                      ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]'
                      : 'bg-[#18181B] border-zinc-500 text-zinc-100'
                    : 'bg-[#09090B] border-[#27272A] text-zinc-500'
                }`}
              >
                {f === 'ALL' ? 'ВСЕ' : TAG_LABELS[f]}
              </button>
            ))}
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск..."
              className="bg-[#09090B] border border-[#27272A] rounded-[3px] px-2.5 py-1 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#121215]">
              <tr className="border-b border-[#27272A] font-mono text-[10px] text-zinc-500">
                <th className="py-2 pr-3">ДАТА</th>
                <th className="py-2 pr-3">КАТЕГОРИЯ</th>
                <th className="py-2 pr-3">ТЕГ</th>
                <th className="py-2 pr-3">ОПИСАНИЕ</th>
                <th className="py-2 pr-3 text-right">СУММА</th>
                <th className="py-2 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272A]/60 text-xs">
              {filteredTx.map((tx) => {
                const isWaste = tx.necessity === 'WASTE';
                const isIncome = tx.type === 'INCOME';
                return (
                  <tr
                    key={tx.id}
                    className={
                      isWaste
                        ? 'bg-[#EF4444]/10 hover:bg-[#EF4444]/15'
                        : 'hover:bg-[#18181B]/40'
                    }
                  >
                    <td className="py-2 pr-3 font-mono text-zinc-400 tabular-nums">
                      {tx.date}
                    </td>
                    <td
                      className={`py-2 pr-3 font-medium ${
                        isWaste ? 'text-[#EF4444]' : 'text-zinc-200'
                      }`}
                    >
                      {tx.category}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[10px] font-semibold ${
                          isWaste
                            ? 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/40'
                            : tx.necessity === 'INVESTMENT' || isIncome
                            ? 'bg-[#10B981]/15 text-[#10B981]'
                            : 'bg-[#18181B] text-zinc-400'
                        }`}
                      >
                        {TAG_LABELS[tx.necessity]}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-zinc-400 truncate max-w-[260px]">
                      {tx.description}
                    </td>
                    <td
                      className={`py-2 pr-3 text-right font-mono font-semibold tabular-nums ${
                        isIncome
                          ? 'text-[#10B981]'
                          : isWaste
                          ? 'text-[#EF4444]'
                          : 'text-zinc-200'
                      }`}
                    >
                      {isIncome ? '+' : '-'}
                      {formatMoney(tx.amount, currency)}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        onClick={() => handleDelete(tx.id)}
                        className="text-zinc-600 hover:text-[#EF4444]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
