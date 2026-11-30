import React from 'react';
import type { ScheduleWorkload, WorkloadMode } from '../../types';
import { pad2, timeToMinutes } from '../../utils/dates';

interface ScheduleWorkloadPanelProps {
  workload: ScheduleWorkload;
  mode: WorkloadMode;
  onInspectDay: (date: string) => void;
}

export const ScheduleWorkloadPanel: React.FC<ScheduleWorkloadPanelProps> = ({
  workload,
  mode,
  onInspectDay,
}) => {
  const maxDayHours = Math.max(8, ...workload.days.map((d) => d.plannedHours), 1);
  const maxHourlyOcc = Math.max(1, ...workload.hourlyLoad.map((h) => h.occupiedCount));
  const totalWindowHours = Math.max(1, workload.days.length * 19);
  const busyPct = Math.round((workload.totalPlannedHours / totalWindowHours) * 100);
  const doneTimePct =
    workload.totalPlannedHours > 0
      ? Math.round((workload.totalDoneHours / workload.totalPlannedHours) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* 4 Workload KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">
            ЗАНЯТО ЧАСОВ ({mode === 'DAY' ? 'ДЕНЬ' : mode === 'WEEK' ? 'НЕДЕЛЯ' : 'МЕСЯЦ'})
          </div>
          <div className="font-mono text-2xl font-bold text-zinc-100 tabular-nums">
            {workload.totalPlannedHours} ч
            <span className="text-xs text-zinc-500 font-normal"> ({busyPct}%)</span>
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1 tabular-nums">
            СРЕДНЕЕ: {workload.avgDailyBusyHours} ч / ДЕНЬ
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">
            ЗАКРЫТО ПО ВРЕМЕНИ
          </div>
          <div className="font-mono text-2xl font-bold text-[#10B981] tabular-nums">
            {workload.totalDoneHours} ч
            <span className="text-xs text-zinc-400 font-normal"> ({doneTimePct}%)</span>
          </div>
          <div className="font-mono text-[10px] text-[#EF4444] mt-1 tabular-nums">
            СОРВАНО: {workload.totalFailedHours} ч
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4">
          <div className="font-mono text-[10px] text-zinc-500 mb-1">
            СВОБОДНЫЙ РЕЗЕРВ (05–24)
          </div>
          <div className="font-mono text-2xl font-bold text-zinc-100 tabular-nums">
            {workload.totalFreeHours} ч
          </div>
          <div className="font-mono text-[10px] text-zinc-500 mt-1 tabular-nums">
            {workload.peakBusyDay
              ? `ПИК: ${workload.peakBusyDay.date.slice(5)} (${workload.peakBusyDay.hours} ч)`
              : 'НЕТ ДАННЫХ'}
          </div>
        </div>

        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-4 space-y-1.5">
          <div className="font-mono text-[10px] text-zinc-500">
            ЧАСЫ ПО КАТЕГОРИЯМ
          </div>
          {workload.categoryHours.length === 0 ? (
            <div className="font-mono text-xs text-zinc-600">НЕТ СЛОТОВ</div>
          ) : (
            <div className="space-y-1">
              {workload.categoryHours.slice(0, 3).map((cat) => (
                <div key={cat.category} className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                  <span className="text-zinc-300 truncate">{cat.category}</span>
                  <span className="text-[#10B981]">
                    {cat.plannedHours}ч ({cat.pct}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* DAY MODE: 19-hour horizontal occupancy strip */}
      {mode === 'DAY' && workload.days[0] && (
        <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold tracking-wider text-zinc-300">
              ШКАЛА ЗАНЯТОСТИ ДНЯ (05:00 – 23:59) · ЗАНЯТО {workload.days[0].plannedHours} Ч · СВОБОДНО {workload.days[0].freeHours} Ч
            </span>
            <span className="font-mono text-[10px] text-zinc-500">
              СЛОТОВ: {workload.days[0].tasksCount}
            </span>
          </div>

          <div className="relative h-9 bg-[#09090B] border border-[#27272A] rounded-[4px] overflow-hidden">
            {/* Hour tick guides */}
            {Array.from({ length: 19 }, (_, idx) => {
              const hr = idx + 5;
              const leftPct = (idx / 19) * 100;
              return (
                <div
                  key={hr}
                  className="absolute top-0 bottom-0 border-l border-[#27272A]/60 pointer-events-none"
                  style={{ left: `${leftPct}%` }}
                >
                  {hr % 2 === 1 && (
                    <span className="font-mono text-[8px] text-zinc-600 pl-0.5 leading-none">
                      {pad2(hr)}
                    </span>
                  )}
                </div>
              );
            })}

            {/* Task segments */}
            {workload.days[0].tasks.map((t) => {
              const sMin = Math.max(5 * 60, timeToMinutes(t.start_time));
              const eMin = Math.min(24 * 60, timeToMinutes(t.end_time));
              const leftPct = ((sMin - 5 * 60) / (19 * 60)) * 100;
              const widthPct = Math.max(0.8, ((eMin - sMin) / (19 * 60)) * 100);
              const colorCls =
                t.status === 'DONE'
                  ? 'bg-[#10B981]/80 border-[#10B981]'
                  : t.status === 'ACTIVE'
                  ? 'bg-[#10B981] border-zinc-100'
                  : t.status === 'FAILED'
                  ? 'bg-[#EF4444]/80 border-[#EF4444]'
                  : 'bg-zinc-500/60 border-zinc-400';

              return (
                <div
                  key={t.id}
                  title={`${t.start_time}–${t.end_time} (${((eMin - sMin) / 60).toFixed(2)} ч) · ${t.title} [${t.status}]`}
                  className={`absolute top-2 bottom-1.5 rounded-[2px] border ${colorCls}`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* WEEK MODE: Bar chart of hours per day + 7x19 hourly occupancy matrix */}
      {mode === 'WEEK' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* 7-day hours bar chart */}
            <div className="xl:col-span-5 bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold text-zinc-200">
                ЧАСЫ ЗАНЯТОСТИ ПО ДНЯМ НЕДЕЛИ
              </div>
              <div className="h-48 flex items-end gap-2 pt-4">
                {workload.days.map((d) => {
                  const totalH = Math.round((d.plannedHours / maxDayHours) * 100);
                  const doneRatio =
                    d.plannedHours > 0 ? Math.round((d.doneHours / d.plannedHours) * 100) : 0;
                  const failRatio =
                    d.plannedHours > 0 ? Math.round((d.failedHours / d.plannedHours) * 100) : 0;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => onInspectDay(d.date)}
                      title={`${d.date}: Занято ${d.plannedHours} ч (Выполнено ${d.doneHours} ч, Провал ${d.failedHours} ч)`}
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1 group"
                    >
                      <span className="font-mono text-[10px] text-zinc-300 tabular-nums">
                        {d.plannedHours}ч
                      </span>
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className="w-full bg-zinc-600 rounded-t-[2px] overflow-hidden flex flex-col justify-end group-hover:ring-1 group-hover:ring-zinc-300"
                          style={{ height: `${Math.max(4, totalH)}%` }}
                        >
                          {failRatio > 0 && (
                            <div className="w-full bg-[#EF4444]" style={{ height: `${failRatio}%` }} />
                          )}
                          {doneRatio > 0 && (
                            <div className="w-full bg-[#10B981]" style={{ height: `${doneRatio}%` }} />
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-zinc-400 group-hover:text-[#10B981]">
                        {d.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-[#27272A] flex items-center gap-4 font-mono text-[10px] text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-[#10B981] rounded-[1px]" /> ВЫПОЛНЕНО
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-[#EF4444] rounded-[1px]" /> ПРОВАЛ
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-zinc-600 rounded-[1px]" /> ПЛАН / АКТИВ
                </span>
              </div>
            </div>

            {/* 7 days x 19 hours occupancy schedule grid */}
            <div className="xl:col-span-7 bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-zinc-200">
                  КАРТА ЗАНЯТЫХ ЧАСОВ НЕДЕЛИ (КЛИК ПО ДНЮ → ДЕТАЛИ)
                </span>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[520px] space-y-1">
                  <div className="grid grid-cols-[68px_repeat(19,minmax(0,1fr))] gap-[3px] mb-1">
                    <div />
                    {Array.from({ length: 19 }, (_, i) => i + 5).map((hr) => (
                      <div key={hr} className="font-mono text-[9px] text-zinc-500 text-center tabular-nums">
                        {pad2(hr)}
                      </div>
                    ))}
                  </div>

                  {workload.days.map((d) => (
                    <div
                      key={d.date}
                      className="grid grid-cols-[68px_repeat(19,minmax(0,1fr))] gap-[3px] items-center"
                    >
                      <button
                        type="button"
                        onClick={() => onInspectDay(d.date)}
                        className="text-left font-mono text-[10px] text-zinc-300 hover:text-[#10B981] truncate"
                      >
                        {d.shortLabel}
                      </button>

                      {Array.from({ length: 19 }, (_, i) => i + 5).map((hr) => {
                        const hStart = hr * 60;
                        const hEnd = (hr + 1) * 60;
                        const match = d.tasks.find((t) => {
                          const s = timeToMinutes(t.start_time);
                          const e = timeToMinutes(t.end_time);
                          return s < hEnd && e > hStart;
                        });
                        let cls = 'bg-[#18181B] border-[#27272A]/60';
                        if (match) {
                          if (match.status === 'DONE') cls = 'bg-[#10B981] border-[#10B981]';
                          else if (match.status === 'ACTIVE') cls = 'bg-[#10B981]/80 border-zinc-200';
                          else if (match.status === 'FAILED') cls = 'bg-[#EF4444] border-[#EF4444]';
                          else cls = 'bg-zinc-400 border-zinc-300';
                        }
                        return (
                          <button
                            key={hr}
                            type="button"
                            onClick={() => onInspectDay(d.date)}
                            title={
                              match
                                ? `${d.date} ${pad2(hr)}:00 — ${match.title} (${match.start_time}–${match.end_time})`
                                : `${d.date} ${pad2(hr)}:00 — Свободно`
                            }
                            className={`aspect-square rounded-[2px] border ${cls} hover:ring-1 hover:ring-zinc-100`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MONTH MODE: Daily Hours Bar Chart + Calendar Grid + Hourly Peak Profile */}
      {mode === 'MONTH' && (
        <div className="space-y-4">
          {/* Bar chart over all days of the month */}
          <div className="bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-zinc-200">
                ГРАФИК ЗАНЯТОСТИ ПО ДНЯМ МЕСЯЦА (ЧАСЫ)
              </span>
              <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                ВСЕГО {workload.totalPlannedHours} Ч · СРЕДНЕЕ {workload.avgDailyBusyHours} Ч/ДЕНЬ
              </span>
            </div>
            <div className="h-44 flex items-end gap-1 pt-4">
              {workload.days.map((d) => {
                const hPct = Math.round((d.plannedHours / maxDayHours) * 100);
                const doneRatio =
                  d.plannedHours > 0 ? Math.round((d.doneHours / d.plannedHours) * 100) : 0;
                const failRatio =
                  d.plannedHours > 0 ? Math.round((d.failedHours / d.plannedHours) * 100) : 0;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => onInspectDay(d.date)}
                    title={`${d.date}: ${d.plannedHours} ч занято (${d.doneHours} ч выполнено, ${d.failedHours} ч провал)`}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1 min-w-0 group"
                  >
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full bg-zinc-600 rounded-t-[2px] overflow-hidden flex flex-col justify-end group-hover:ring-1 group-hover:ring-zinc-200"
                        style={{ height: `${d.plannedHours > 0 ? Math.max(6, hPct) : 2}%` }}
                      >
                        {failRatio > 0 && (
                          <div className="w-full bg-[#EF4444]" style={{ height: `${failRatio}%` }} />
                        )}
                        {doneRatio > 0 && (
                          <div className="w-full bg-[#10B981]" style={{ height: `${doneRatio}%` }} />
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-[9px] text-zinc-500 tabular-nums">
                      {Number(d.shortLabel) % 2 === 1 ? d.shortLabel : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Calendar Grid of Monthly Days */}
            <div className="xl:col-span-7 bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold text-zinc-200">
                КАЛЕНДАРЬ ЧАСОВ ЗАНЯТОСТИ (КЛИК → ПЕРЕЙТИ В ДЕНЬ)
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'].map((w) => (
                  <div key={w} className="font-mono text-[10px] text-zinc-500 text-center">
                    {w}
                  </div>
                ))}
                {(() => {
                  if (workload.days.length === 0) return null;
                  const first = workload.days[0].date;
                  const [fy, fm, fd] = first.split('-').map(Number);
                  const offset = (new Date(fy, fm - 1, fd).getDay() + 6) % 7;
                  const pads = Array.from({ length: offset }, (_, i) => (
                    <div key={`pad-${i}`} />
                  ));
                  const items = workload.days.map((d) => (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => onInspectDay(d.date)}
                      className={`p-2 rounded-[4px] border text-left transition-colors ${
                        d.tasksCount === 0
                          ? 'bg-[#09090B] border-[#27272A]/60 text-zinc-600'
                          : d.efficiencyPct >= 80
                          ? 'bg-[#10B981]/10 border-[#10B981]/40 hover:border-[#10B981]'
                          : 'bg-[#EF4444]/10 border-[#EF4444]/40 hover:border-[#EF4444]'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                        <span className="text-zinc-300 font-bold">{d.shortLabel}</span>
                        <span
                          className={
                            d.tasksCount === 0
                              ? 'text-zinc-600'
                              : d.efficiencyPct >= 80
                              ? 'text-[#10B981]'
                              : 'text-[#EF4444]'
                          }
                        >
                          {d.plannedHours}ч
                        </span>
                      </div>
                      <div className="font-mono text-[9px] text-zinc-500 mt-0.5 tabular-nums">
                        {d.tasksCount} сл · {d.efficiencyPct}%
                      </div>
                    </button>
                  ));
                  return [...pads, ...items];
                })()}
              </div>
            </div>

            {/* Hourly Distribution across the Month */}
            <div className="xl:col-span-5 bg-[#121215] border border-[#27272A] rounded-[6px] p-4 space-y-3">
              <div className="font-mono text-xs font-semibold text-zinc-200">
                ЗАГРУЗКА ПО ЧАСАМ СУТОК ЗА МЕСЯЦ
              </div>
              <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                {workload.hourlyLoad.map((h) => {
                  const pct = Math.round((h.occupiedCount / maxHourlyOcc) * 100);
                  return (
                    <div key={h.hour} className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                      <span className="w-11 text-zinc-400">{h.label}</span>
                      <div className="flex-1 h-2 bg-[#18181B] rounded-[1px] overflow-hidden">
                        <div
                          className={`h-full ${
                            h.occupiedCount === 0
                              ? 'bg-transparent'
                              : h.doneRatePct >= 80
                              ? 'bg-[#10B981]'
                              : 'bg-[#EF4444]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right text-zinc-400">
                        {h.occupiedCount}д ({h.doneRatePct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
