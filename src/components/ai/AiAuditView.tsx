import React, { useState } from 'react';
import { Cpu, Play, Settings2, TrendingUp } from 'lucide-react';
import type { AiAudit, BehavioralFactsSnapshot } from '../../types';
import { formatMoney } from '../../utils/format';

interface AiAuditViewProps {
  audits: AiAudit[];
  snapshot: BehavioralFactsSnapshot | null;
  currency: string;
  onRunAudit: (periodType: 'WEEK' | 'MONTH' | 'AD_HOC') => Promise<void>;
  onOpenSettings: () => void;
  onOpenAiCommand: () => void;
}

const AXES = [
  { key: 'stress_resilience', label: 'Стрессоустойчивость', invert: false },
  { key: 'willpower', label: 'Волевой контроль', invert: false },
  { key: 'financial_rationality', label: 'Фин. рациональность', invert: false },
  { key: 'consistency', label: 'Последовательность', invert: false },
  { key: 'impulsivity', label: 'Импульсивность', invert: true },
] as const;

const CharacterRadar: React.FC<{ audit: AiAudit }> = ({ audit }) => {
  const cx = 140;
  const cy = 125;
  const r = 82;
  const values = AXES.map((ax) => {
    const raw = audit[ax.key];
    return { label: ax.label, raw, plotVal: ax.invert ? 100 - raw : raw, invert: ax.invert };
  });

  const pointAt = (idx: number, pct: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / values.length;
    const dist = (pct / 100) * r;
    return {
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist,
    };
  };

  const polyPoints = values
    .map((v, i) => {
      const p = pointAt(i, v.plotVal);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 280 250" className="w-full max-w-[280px] mx-auto">
      {[25, 50, 75, 100].map((ring) => {
        const ringPts = values
          .map((_, i) => {
            const p = pointAt(i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={ring}
            points={ringPts}
            fill="none"
            stroke="#27272A"
            strokeWidth="1"
          />
        );
      })}
      {values.map((_, i) => {
        const outer = pointAt(i, 100);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={outer.x}
            y2={outer.y}
            stroke="#27272A"
            strokeWidth="1"
          />
        );
      })}
      <polygon
        points={polyPoints}
        fill="#10B981"
        fillOpacity="0.18"
        stroke="#10B981"
        strokeWidth="1.75"
      />
      {values.map((v, i) => {
        const dot = pointAt(i, v.plotVal);
        const lblPt = pointAt(i, 122);
        return (
          <g key={v.label}>
            <circle cx={dot.x} cy={dot.y} r="3" fill="#10B981" />
            <text
              x={lblPt.x}
              y={lblPt.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#A1A1AA"
              fontSize="8.5"
              fontFamily="JetBrains Mono, monospace"
            >
              {v.label.slice(0, 14)} ({v.raw})
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const AiAuditView: React.FC<AiAuditViewProps> = ({
  audits,
  snapshot,
  currency,
  onRunAudit,
  onOpenSettings,
  onOpenAiCommand,
}) => {
  const [running, setRunning] = useState(false);
  const [selectedAuditId, setSelectedAuditId] = useState<number | null>(null);
  const [err, setErr] = useState('');

  const activeAudit =
    audits.find((a) => a.id === selectedAuditId) || audits[0] || null;

  const triggerAudit = async (periodType: 'WEEK' | 'MONTH' | 'AD_HOC') => {
    setRunning(true);
    setErr('');
    try {
      await onRunAudit(periodType);
      setSelectedAuditId(null);
    } catch (e: any) {
      setErr(e?.message || 'Ошибка выполнения ИИ-аудита');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs font-semibold text-zinc-100">
            <Cpu className="w-4 h-4 text-[#10B981]" />
            АУДИТ ХАРАКТЕРА И ПОВЕДЕНЧЕСКАЯ ТЕЛЕМЕТРИЯ
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
            {activeAudit
              ? `ПОСЛЕДНИЙ АУДИТ: ${activeAudit.created_at.slice(0, 10)} · ДВИЖОК: ${activeAudit.provider} / ${activeAudit.model}`
              : 'АУДИТЫ ЕЩЕ НЕ ЗАПУСКАЛИСЬ'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            disabled={running}
            onClick={() => triggerAudit('WEEK')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-zinc-950 font-mono text-xs font-bold rounded-[4px]"
          >
            <Play className="w-3 h-3" />
            {running ? 'АНАЛИЗ...' : 'АУДИТ ЗА НЕДЕЛЮ'}
          </button>
          <button
            disabled={running}
            onClick={() => triggerAudit('MONTH')}
            className="px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] text-zinc-200 font-mono text-xs rounded-[4px]"
          >
            АУДИТ ЗА МЕСЯЦ
          </button>
          <button
            onClick={onOpenAiCommand}
            className="px-3 py-1.5 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] text-zinc-200 font-mono text-xs rounded-[4px]"
          >
            СПРОСИТЬ ИИ [Ctrl+K]
          </button>
          <button
            onClick={onOpenSettings}
            className="p-1.5 bg-[#09090B] hover:bg-[#18181B] border border-[#27272A] text-zinc-400 rounded-[4px]"
            title="Настройка API ключа"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {err && (
        <div className="px-4 py-2.5 bg-[#EF4444]/15 border border-[#EF4444] rounded-[4px] font-mono text-xs text-[#EF4444]">
          {err}
        </div>
      )}

      {snapshot && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3.5">
            <div className="font-mono text-[10px] text-zinc-500">ПРОВАЛ УТРА → СРЫВ</div>
            <div className="font-mono text-lg font-bold text-[#EF4444] tabular-nums mt-1">
              {snapshot.stats30d.relapseRateWhenMorningFailedPct}%
              <span className="text-xs text-zinc-500 font-normal">
                {' '}
                против {snapshot.stats30d.relapseRateWhenMorningDonePct}%
              </span>
            </div>
          </div>
          <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3.5">
            <div className="font-mono text-[10px] text-zinc-500">ПРОВАЛ УТРА → WASTE СРЕД.</div>
            <div className="font-mono text-lg font-bold text-[#EF4444] tabular-nums mt-1">
              {formatMoney(snapshot.stats30d.wasteSpendOnFailedMorningAvg, currency)}
              <span className="text-xs text-zinc-500 font-normal">
                {' '}
                против {formatMoney(snapshot.stats30d.wasteSpendOnCleanMorningAvg, currency)}
              </span>
            </div>
          </div>
          <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3.5">
            <div className="font-mono text-[10px] text-zinc-500">ПИК УЯЗВИМОСТИ</div>
            <div className="font-mono text-lg font-bold text-zinc-100 tabular-nums mt-1">
              {snapshot.stats30d.peakRelapseHourRange}
            </div>
            <div className="font-mono text-[10px] text-zinc-500">
              ТРИГГЕР: {snapshot.stats30d.topTrigger}
            </div>
          </div>
          <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-3.5">
            <div className="font-mono text-[10px] text-zinc-500">САМЫЙ СЛАБЫЙ СЛОТ</div>
            <div className="font-mono text-lg font-bold text-zinc-100 tabular-nums mt-1">
              {snapshot.stats30d.mostFailedSlotHour}
            </div>
            <div className="font-mono text-[10px] text-zinc-500">
              КАТ: {snapshot.stats30d.mostFailedCategory}
            </div>
          </div>
        </div>
      )}

      {activeAudit && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          <div className="xl:col-span-5 bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-4">
            <div className="font-mono text-xs font-semibold tracking-wider text-zinc-200">
              ОБЪЕКТИВНЫЕ ИНДЕКСЫ ХАРАКТЕРА (0–100)
            </div>

            <CharacterRadar audit={activeAudit} />

            <div className="space-y-2.5 pt-2 border-t border-[#27272A]/70">
              {AXES.map((ax) => {
                const val = activeAudit[ax.key];
                const isBad = ax.invert ? val >= 55 : val < 55;
                const isGood = ax.invert ? val <= 35 : val >= 75;
                return (
                  <div key={ax.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-300">
                        {ax.label}
                        {ax.invert && (
                          <span className="font-mono text-[9px] text-zinc-500 ml-1.5">
                            (НИЖЕ=ЛУЧШЕ)
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          isBad ? 'text-[#EF4444]' : isGood ? 'text-[#10B981]' : 'text-zinc-200'
                        }`}
                      >
                        {val}/100
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#18181B] rounded-[1px] overflow-hidden">
                      <div
                        className={`h-full ${
                          isBad ? 'bg-[#EF4444]' : isGood ? 'bg-[#10B981]' : 'bg-zinc-400'
                        }`}
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="xl:col-span-7 space-y-4">
            <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-zinc-200">
                  АНАЛИТИЧЕСКИЙ ВЕРДИКТ [{activeAudit.period_type}: {activeAudit.period_start} →{' '}
                  {activeAudit.period_end}]
                </span>
                {activeAudit.provider === 'local-diagnostic' && (
                  <button
                    onClick={onOpenSettings}
                    className="font-mono text-[10px] text-amber-400 hover:underline"
                  >
                    ЛОКАЛЬНЫЙ ДВИЖОК · ДОБАВИТЬ API КЛЮЧ
                  </button>
                )}
              </div>
              <p className="text-sm text-zinc-200 leading-relaxed">{activeAudit.summary}</p>
            </div>

            <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-2.5">
              <div className="font-mono text-xs font-semibold text-[#EF4444]">
                ВЫЯВЛЕННЫЕ ПОВЕДЕНЧЕСКИЕ СВЯЗИ
              </div>
              <ul className="space-y-2">
                {activeAudit.correlations.map((c, idx) => (
                  <li
                    key={idx}
                    className="p-2.5 bg-[#09090B] border border-[#27272A] rounded-[4px] text-xs text-zinc-300 leading-relaxed flex gap-2.5"
                  >
                    <span className="font-mono text-[#EF4444] font-bold">
                      0{idx + 1}
                    </span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-2.5">
              <div className="font-mono text-xs font-semibold text-[#10B981]">
                СТРАТЕГИЯ КОРРЕКЦИИ (3 ПУНКТА)
              </div>
              <div className="space-y-2">
                {activeAudit.correction_plan.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 bg-[#09090B] border border-[#10B981]/30 rounded-[4px] text-xs text-zinc-200 leading-relaxed flex gap-2.5"
                  >
                    <span className="font-mono text-[#10B981] font-bold">
                      П{idx + 1}
                    </span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {audits.length > 1 && (
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-2.5">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold text-zinc-300">
            <TrendingUp className="w-3.5 h-3.5 text-[#10B981]" />
            АРХИВ АУДИТОВ ({audits.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {audits.map((a) => {
              const selected = activeAudit?.id === a.id;
              return (
                <button
                  key={a.id}
                  onClick={() => setSelectedAuditId(a.id)}
                  className={`p-3 rounded-[4px] border text-left transition-colors ${
                    selected
                      ? 'bg-[#18181B] border-[#10B981]'
                      : 'bg-[#09090B] border-[#27272A] hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] mb-1">
                    <span className="text-[#10B981]">{a.period_type}</span>
                    <span className="text-zinc-500">{a.created_at.slice(0, 10)}</span>
                  </div>
                  <div className="font-mono text-[11px] text-zinc-200 tabular-nums">
                    ВОЛЯ {a.willpower} · ИМП {a.impulsivity} · ФИН {a.financial_rationality}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate mt-1">{a.summary}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
