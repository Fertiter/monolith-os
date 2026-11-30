import React, { useState } from 'react';
import type { FinanceSummary } from '../../types';
import { formatCompactMoney, formatMoney } from '../../utils/format';

interface FinanceChartsProps {
  summary: FinanceSummary;
  currency: string;
}

export const FinanceCharts: React.FC<FinanceChartsProps> = ({ summary, currency }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = summary.capitalSeries;
  const width = 640;
  const height = 210;
  const padL = 64;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const balances = series.map((s) => s.balance);
  const minVal = balances.length ? Math.min(...balances) : 0;
  const maxVal = balances.length ? Math.max(...balances) : 100;
  const span = Math.max(1, maxVal - minVal);
  const yMin = minVal - span * 0.08;
  const yMax = maxVal + span * 0.08;
  const ySpan = Math.max(1, yMax - yMin);

  const pts = series.map((pt, i) => {
    const x = padL + (series.length > 1 ? (i / (series.length - 1)) * plotW : plotW / 2);
    const y = padT + (1 - (pt.balance - yMin) / ySpan) * plotH;
    return { x, y, ...pt };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const maxCat = Math.max(1, ...summary.categoryBreakdown.map((c) => c.total));
  const hoveredPt = hoverIdx !== null ? pts[hoverIdx] : null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-7 bg-[#121215] border border-[#27272A] rounded-[6px] p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-mono text-xs font-semibold tracking-wider text-zinc-200">
              ТРАЕКТОРИЯ КАПИТАЛА ({series.length} ДН.)
            </h3>
            <div className="font-mono text-[10px] text-zinc-500 mt-0.5 tabular-nums">
              {hoveredPt
                ? `${hoveredPt.date}: ${formatMoney(hoveredPt.balance, currency)}`
                : `ДИАПАЗОН: ${formatCompactMoney(minVal, currency)} → ${formatCompactMoney(maxVal, currency)}`}
            </div>
          </div>
          {series.length >= 2 && (
            <div
              className={`font-mono text-xs font-semibold tabular-nums ${
                series[series.length - 1].balance >= series[0].balance
                  ? 'text-[#10B981]'
                  : 'text-[#EF4444]'
              }`}
            >
              {series[series.length - 1].balance >= series[0].balance ? '+' : ''}
              {formatMoney(series[series.length - 1].balance - series[0].balance, currency)}
            </div>
          )}
        </div>

        <div className="w-full">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + t * plotH;
              const val = yMax - t * ySpan;
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={width - padR}
                    y1={y}
                    y2={y}
                    stroke="var(--m-chart-grid)"
                    strokeDasharray={t === 1 ? undefined : '2 3'}
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    fill="var(--m-chart-axis)"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatCompactMoney(val, '')}
                  </text>
                </g>
              );
            })}

            {areaPath && <path d={areaPath} fill="var(--m-accent)" fillOpacity="0.1" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="var(--m-accent)"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
            )}

            {pts.map((p, idx) => (
              <rect
                key={p.date}
                x={p.x - plotW / Math.max(1, pts.length) / 2}
                y={padT}
                width={Math.max(2, plotW / Math.max(1, pts.length))}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => setHoverIdx((cur) => (cur === idx ? null : idx))}
              />
            ))}

            {hoveredPt && (
              <g>
                <line
                  x1={hoveredPt.x}
                  x2={hoveredPt.x}
                  y1={padT}
                  y2={padT + plotH}
                  stroke="var(--m-border-strong)"
                  strokeWidth="1"
                />
                <circle cx={hoveredPt.x} cy={hoveredPt.y} r="3.5" fill="var(--m-accent)" />
              </g>
            )}

            {pts.length > 0 && (
              <>
                <text
                  x={padL}
                  y={height - 6}
                  fill="var(--m-chart-axis)"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pts[0].date}
                </text>
                <text
                  x={padL + plotW / 2}
                  y={height - 6}
                  textAnchor="middle"
                  fill="var(--m-chart-axis)"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pts[Math.floor(pts.length / 2)].date}
                </text>
                <text
                  x={width - padR}
                  y={height - 6}
                  textAnchor="end"
                  fill="var(--m-chart-axis)"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pts[pts.length - 1].date}
                </text>
              </>
            )}
          </svg>
        </div>
      </div>

      <div className="xl:col-span-5 bg-[#121215] border border-[#27272A] rounded-[6px] p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-mono text-xs font-semibold tracking-wider text-zinc-200">
              РАСХОДЫ ПО КАТЕГОРИЯМ (30 ДН.)
            </h3>
            <span className="font-mono text-[10px] text-[#EF4444]">
              МУСОРНЫЕ: {formatMoney(summary.monthWaste, currency)}
            </span>
          </div>

          <div className="space-y-3">
            {summary.categoryBreakdown.length === 0 ? (
              <div className="py-10 text-center font-mono text-xs text-zinc-600">
                НЕТ РАСХОДОВ ЗА 30 ДНЕЙ
              </div>
            ) : (
              summary.categoryBreakdown.map((cat) => {
                const totalPct = Math.round((cat.total / maxCat) * 100);
                const wastePct = cat.total > 0 ? Math.round((cat.waste / cat.total) * 100) : 0;
                const isWasteHeavy = wastePct > 40;
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={isWasteHeavy ? 'text-[#EF4444] font-medium' : 'text-zinc-200'}>
                        {cat.category}
                      </span>
                      <span className="font-mono text-zinc-300 tabular-nums">
                        {formatMoney(cat.total, currency)}
                      </span>
                    </div>
                    <div className="h-2 bg-[#18181B] rounded-[2px] overflow-hidden flex">
                      {cat.essential > 0 && (
                        <div
                          className="h-full bg-zinc-400"
                          style={{ width: `${(cat.essential / maxCat) * 100}%` }}
                        />
                      )}
                      {cat.investment > 0 && (
                        <div
                          className="h-full bg-[#10B981]"
                          style={{ width: `${(cat.investment / maxCat) * 100}%` }}
                        />
                      )}
                      {cat.waste > 0 && (
                        <div
                          className="h-full bg-[#EF4444]"
                          style={{ width: `${(cat.waste / maxCat) * 100}%` }}
                        />
                      )}
                      {cat.essential === 0 && cat.investment === 0 && cat.waste === 0 && (
                        <div className="h-full bg-zinc-500" style={{ width: `${totalPct}%` }} />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="mt-4 pt-2.5 border-t border-[#27272A]/70 flex items-center gap-4 font-mono text-[10px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 bg-zinc-400 rounded-[1px]" /> БАЗОВЫЕ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 bg-[#10B981] rounded-[1px]" /> ИНВЕСТИЦИИ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 bg-[#EF4444] rounded-[1px]" /> МУСОР (WASTE)
          </span>
        </div>
      </div>
    </div>
  );
};
