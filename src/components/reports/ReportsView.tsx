import React from 'react';
import { Activity, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DailyCheckin, PeriodReport, PeriodType } from '../../types';
import { formatCompactMoney, formatMoney } from '../../utils/format';

interface ReportsViewProps {
  period: PeriodType;
  anchorDate: string;
  report: PeriodReport | null;
  recentCheckins?: DailyCheckin[];
  currency: string;
  onChangePeriod: (p: PeriodType) => void;
  onStepPeriod: (dir: -1 | 1) => void;
}

const PERIOD_OPTIONS: { id: PeriodType; label: string }[] = [
  { id: 'DAY', label: 'ДЕНЬ' },
  { id: 'WEEK', label: 'НЕДЕЛЯ' },
  { id: 'MONTH', label: 'МЕСЯЦ' },
  { id: 'YEAR', label: 'ГОД' },
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  period,
  report,
  recentCheckins = [],
  currency,
  onChangePeriod,
  onStepPeriod,
}) => {
  if (!report) {
    return (
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-8 text-center font-mono text-xs text-zinc-500">
        ЗАГРУЗКА ОТЧЕТА...
      </div>
    );
  }

  const periodCheckins = recentCheckins.filter(
    (c) => c.date >= report.startDate && c.date <= report.endDate
  );
  const wellnessPool = periodCheckins.length ? periodCheckins : recentCheckins.slice(0, 7);
  const avgMood = wellnessPool.length
    ? (wellnessPool.reduce((s, c) => s + Number(c.mood || 3), 0) / wellnessPool.length).toFixed(1)
    : null;
  const avgEnergy = wellnessPool.length
    ? (wellnessPool.reduce((s, c) => s + Number(c.energy || 3), 0) / wellnessPool.length).toFixed(1)
    : null;

  const maxSpendBar = Math.max(
    report.dailyLimit,
    ...report.dailyBars.map((b) => b.expense),
    1
  );
  const maxRelapseBucket = Math.max(1, ...report.relapseTrend.map((r) => r.count));

  const capBalances = report.capitalTrend.map((c) => c.balance);
  const capMin = capBalances.length ? Math.min(...capBalances) : 0;
  const capMax = capBalances.length ? Math.max(...capBalances) : 100;
  const capSpan = Math.max(1, capMax - capMin);

  return (
    <div className="space-y-4">
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-[#09090B] border border-[#27272A] p-0.5 rounded-[4px]">
          {PERIOD_OPTIONS.map((p) => (
            <button
              key={p.id}
              onClick={() => onChangePeriod(p.id)}
              className={`px-3.5 py-1.5 font-mono text-xs font-semibold rounded-[3px] transition-colors ${
                period === p.id
                  ? 'bg-[#10B981] text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onStepPeriod(-1)}
            className="p-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[3px] text-zinc-300"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-xs font-semibold text-zinc-100 px-2 tabular-nums">
            {report.label}
          </span>
          <button
            onClick={() => onStepPeriod(1)}
            className="p-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] rounded-[3px] text-zinc-300"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="text-zinc-500">ИНДЕКС ДИСЦИПЛИНЫ:</span>
          <span
            className={`text-base font-bold ${
              report.disciplineIndex >= 75
                ? 'text-[#10B981]'
                : report.disciplineIndex >= 50
                ? 'text-zinc-100'
                : 'text-[#EF4444]'
            }`}
          >
            {report.disciplineIndex}/100
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">КПД РАСПИСАНИЯ</div>
          <div
            className={`font-mono text-2xl font-bold tabular-nums ${
              report.totalTasks === 0
                ? 'text-zinc-300'
                : report.taskEfficiencyPct >= 80
                ? 'text-[#10B981]'
                : 'text-[#EF4444]'
            }`}
          >
            {report.taskEfficiencyPct}%
          </div>
          <div className="font-mono text-[10px] text-zinc-400 mt-1 tabular-nums">
            {report.doneTasks}/{report.totalTasks} ВЫП · {report.failedTasks} СОРВ
            {report.efficiencyDeltaPct !== null && (
              <span
                className={`ml-1.5 ${
                  report.efficiencyDeltaPct >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                ({report.efficiencyDeltaPct >= 0 ? '+' : ''}
                {report.efficiencyDeltaPct}%)
              </span>
            )}
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">ПРИВЫЧКИ (+)</div>
          <div className="font-mono text-2xl font-bold text-zinc-100 tabular-nums">
            {report.habitConsistencyPct}%
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1">РЕГУЛЯРНОСТЬ</div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">СРЫВЫ</div>
          <div
            className={`font-mono text-2xl font-bold tabular-nums ${
              report.relapseCount === 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {report.relapseCount}
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1">
            {report.relapseCount === 0 ? 'ЧИСТЫЙ ПЕРИОД' : 'ЗАФИКСИРОВАНЫ СРЫВЫ'}
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">РАСХОДЫ ПЕРИОДА</div>
          <div className="font-mono text-2xl font-bold text-zinc-100 tabular-nums">
            {formatCompactMoney(report.totalExpense, currency)}
          </div>
          <div className="font-mono text-[10px] text-zinc-400 mt-1 tabular-nums">
            WASTE: <span className="text-[#EF4444]">{formatCompactMoney(report.wasteExpense, currency)}</span>
            {report.spendDeltaPct !== null && (
              <span
                className={`ml-1.5 ${
                  report.spendDeltaPct <= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                }`}
              >
                ({report.spendDeltaPct >= 0 ? '+' : ''}
                {report.spendDeltaPct}%)
              </span>
            )}
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">СБЕРЕЖЕНИЯ / ДОХОД</div>
          <div
            className={`font-mono text-2xl font-bold tabular-nums ${
              report.totalIncome - report.totalExpense >= 0
                ? 'text-[#10B981]'
                : 'text-[#EF4444]'
            }`}
          >
            {report.savingsRatePct}%
          </div>
          <div className="font-mono text-[10px] text-zinc-400 mt-1 tabular-nums">
            ДОХОД: {formatCompactMoney(report.totalIncome, currency)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4 flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] text-zinc-500 mb-1">
              ГЛАВНАЯ УТЕЧКА ВРЕМЕНИ (ЧАСТЫЙ ПРОВАЛ)
            </div>
            <div className="font-mono text-sm font-semibold text-[#EF4444]">
              {report.mainTimeLeak ? report.mainTimeLeak.label : 'НЕТ ПРОВАЛОВ'}
            </div>
          </div>
          {report.mainTimeLeak && (
            <div className="font-mono text-lg font-bold text-[#EF4444] tabular-nums">
              {report.mainTimeLeak.count}x
            </div>
          )}
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4 flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] text-zinc-500 mb-1">
              ГЛАВНАЯ УТЕЧКА ДЕНЕГ
            </div>
            <div className="font-mono text-sm font-semibold text-[#EF4444]">
              {report.mainMoneyLeak ? report.mainMoneyLeak.category : 'НЕТ РАСХОДОВ'}
            </div>
          </div>
          {report.mainMoneyLeak && (
            <div className="font-mono text-lg font-bold text-[#EF4444] tabular-nums">
              {formatMoney(report.mainMoneyLeak.amount, currency)}
            </div>
          )}
        </div>
      </div>

      {wellnessPool.length > 0 && avgMood && avgEnergy && (
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-[#10B981]" />
            <div>
              <div className="font-mono text-[10px] text-zinc-500">
                САМОЧУВСТВИЕ ({wellnessPool.length} ОТМ.)
              </div>
              <div className="font-mono text-xs font-semibold text-zinc-200 tabular-nums mt-0.5">
                НАСТРОЕНИЕ {avgMood}/5 · ЭНЕРГИЯ {avgEnergy}/5
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {wellnessPool.slice(0, 5).map((c) => (
              <div
                key={c.date}
                title={`${c.date}: Настроение ${c.mood}/5, Энергия ${c.energy}/5, Фокус: ${c.focus_clarity}, Сон: ${c.sleep_quality}`}
                className="px-2 py-1 bg-[#09090B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-zinc-300 tabular-nums"
              >
                {c.date.slice(5)} · <span className="text-[#10B981] font-bold">{c.mood}</span>/{c.energy} · {c.focus_clarity}
              </div>
            ))}
          </div>
        </div>
      )}

      {period === 'DAY' && (
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs font-semibold text-zinc-200">
              СЛОТЫ ДНЯ ({report.tasksInPeriod.length})
            </h3>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              ПОТРАЧЕНО: {formatMoney(report.totalExpense, currency)} /{' '}
              {formatMoney(report.dailyLimit, currency)}
            </span>
          </div>
          {report.tasksInPeriod.length === 0 ? (
            <div className="py-6 text-center font-mono text-xs text-zinc-600">
              НЕТ СЛОТОВ ЗА ЭТОТ ДЕНЬ
            </div>
          ) : (
            <div className="divide-y divide-[#27272A]/60">
              {report.tasksInPeriod.map((t) => (
                <div
                  key={t.id}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-zinc-400 tabular-nums shrink-0">
                      {t.start_time}–{t.end_time}
                    </span>
                    <span className="text-zinc-200 truncate">{t.title}</span>
                  </div>
                  <span
                    className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-[2px] ${
                      t.status === 'DONE'
                        ? 'bg-[#10B981]/15 text-[#10B981]'
                        : t.status === 'FAILED'
                        ? 'bg-[#EF4444]/15 text-[#EF4444]'
                        : 'bg-[#18181B] text-zinc-400'
                    }`}
                  >
                    {t.status === 'DONE'
                      ? 'ВЫПОЛНЕНО'
                      : t.status === 'FAILED'
                      ? 'ПРОВАЛ'
                      : t.status === 'ACTIVE'
                      ? 'АКТИВЕН'
                      : 'ОЖИДАНИЕ'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {period === 'MONTH' && (
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs font-semibold text-zinc-200">
              МАТРИЦА ДИСЦИПЛИНЫ ЗА МЕСЯЦ
            </h3>
            <span className="font-mono text-[10px] text-zinc-500">
              ИДЕАЛЬНО: {report.dailyBars.filter((d) => d.status === 'IDEAL').length} · ПРОВАЛ:{' '}
              {report.dailyBars.filter((d) => d.status === 'FAILED').length}
            </span>
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-10 xl:grid-cols-[repeat(16,minmax(0,1fr))] gap-1.5">
            {report.dailyBars.map((d) => (
              <div
                key={d.date}
                title={`${d.date}: ЗАДАЧИ ${d.taskPct}% · РАСХОД ${formatMoney(d.expense, currency)} · СРЫВЫ ${d.relapses}`}
                className={`p-2 rounded-[3px] border font-mono text-[10px] tabular-nums ${
                  d.status === 'IDEAL'
                    ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                    : d.status === 'FAILED'
                    ? 'bg-[#EF4444]/15 border-[#EF4444]/50 text-[#EF4444]'
                    : 'bg-[#18181B] border-[#27272A] text-zinc-600'
                }`}
              >
                <div className="font-bold">{d.shortLabel}</div>
                <div className="text-[9px] opacity-80">{d.taskPct}%</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {period !== 'DAY' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
            <div className="font-mono text-xs font-semibold text-zinc-200">
              КПД РАСПИСАНИЯ (%)
            </div>
            <div className="h-44 flex items-end gap-1 pt-4">
              {report.dailyBars.map((b) => (
                <div
                  key={b.date}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1 min-w-0"
                  title={`${b.shortLabel}: ${b.taskPct}%`}
                >
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-[2px] ${
                        b.status === 'NODATA'
                          ? 'bg-[#18181B]'
                          : b.taskPct >= 80
                          ? 'bg-[#10B981]'
                          : 'bg-[#EF4444]'
                      }`}
                      style={{ height: `${Math.max(4, b.taskPct)}%` }}
                    />
                  </div>
                  <span className="font-mono text-[9px] text-zinc-500 truncate w-full text-center">
                    {report.dailyBars.length > 16 ? (Number(b.shortLabel) % 2 === 1 ? b.shortLabel : '') : b.shortLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
            <div className="font-mono text-xs font-semibold text-zinc-200">
              РАСХОДЫ И WASTE ({currency})
            </div>
            <div className="h-44 flex items-end gap-1 pt-4">
              {report.dailyBars.map((b) => {
                const hPct = Math.round((b.expense / maxSpendBar) * 100);
                const wasteH = b.expense > 0 ? Math.round((b.waste / b.expense) * 100) : 0;
                return (
                  <div
                    key={b.date}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1 min-w-0"
                    title={`${b.shortLabel}: ${formatMoney(b.expense, currency)} (WASTE ${formatMoney(b.waste, currency)})`}
                  >
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full bg-zinc-500 rounded-t-[2px] overflow-hidden flex flex-col justify-end"
                        style={{ height: `${Math.max(3, hPct)}%` }}
                      >
                        {b.waste > 0 && (
                          <div
                            className="w-full bg-[#EF4444]"
                            style={{ height: `${wasteH}%` }}
                          />
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-[9px] text-zinc-500 truncate w-full text-center">
                      {report.dailyBars.length > 16 ? (Number(b.shortLabel) % 2 === 1 ? b.shortLabel : '') : b.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {period !== 'DAY' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-zinc-200">
                ДИНАМИКА КАПИТАЛА
              </span>
              <span className="font-mono text-xs text-[#10B981] tabular-nums">
                {capBalances.length
                  ? `${formatCompactMoney(capBalances[0], currency)} → ${formatCompactMoney(capBalances[capBalances.length - 1], currency)}`
                  : ''}
              </span>
            </div>
            <svg viewBox="0 0 500 120" className="w-full h-28">
              {report.capitalTrend.length > 1 && (
                <path
                  d={report.capitalTrend
                    .map((p, idx) => {
                      const x = (idx / (report.capitalTrend.length - 1)) * 490 + 5;
                      const y = 110 - ((p.balance - capMin) / capSpan) * 95;
                      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2"
                />
              )}
            </svg>
          </div>

          <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-zinc-200">
                ДИНАМИКА СРЫВОВ
              </span>
              <span className="font-mono text-xs text-zinc-400 tabular-nums">
                ВСЕГО: {report.relapseCount}
              </span>
            </div>
            <div className="h-28 flex items-end gap-2 pt-2">
              {report.relapseTrend.map((b, i) => (
                <div key={i} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
                  <span className="font-mono text-[9px] text-zinc-400 tabular-nums">
                    {b.count}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-[2px] ${
                        b.count === 0 ? 'bg-[#10B981]/50' : 'bg-[#EF4444]'
                      }`}
                      style={{
                        height: `${b.count === 0 ? 6 : Math.max(12, Math.round((b.count / maxRelapseBucket) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[9px] text-zinc-500">{b.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
