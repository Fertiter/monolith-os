import React from 'react';
import {
  LayoutGrid,
  Clock,
  ShieldAlert,
  Wallet,
  BarChart3,
  Cpu,
  Settings,
  Lock,
  Terminal,
  Zap,
} from 'lucide-react';
import type { SavingsAndDreamsSummary, Task } from '../../types';
import { formatCountdownSeconds, timeToMinutes } from '../../utils/dates';
import { formatMoney } from '../../utils/format';

export type NavTab =
  | 'today'
  | 'heatmap'
  | 'schedule'
  | 'habits'
  | 'finance'
  | 'reports'
  | 'ai'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeTask: Task | null;
  nowMs: number;
  todaySpend: number;
  dailyLimit: number;
  currency: string;
  dreamsSummary: SavingsAndDreamsSummary;
  onEnterLockIn: () => void;
  onOpenAiCommand: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: 'СЕГОДНЯ', sub: 'ОПЕРАТИВНЫЙ ПУЛЬТ', icon: Zap },
  { id: 'heatmap', label: 'МАТРИЦА ДИСЦИПЛИНЫ', sub: 'ГОД И МЕСЯЦ', icon: LayoutGrid },
  { id: 'schedule', label: 'РАСПИСАНИЕ', sub: 'ЖЕСТКИЕ СЛОТЫ', icon: Clock },
  { id: 'habits', label: 'ПРИВЫЧКИ', sub: 'ПРОТОКОЛ ОЧИСТКИ', icon: ShieldAlert },
  { id: 'finance', label: 'ЛИЧНЫЙ БАНК', sub: 'КАПИТАЛ И МЕЧТА', icon: Wallet },
  { id: 'reports', label: 'ОТЧЕТНОСТЬ', sub: 'Д / Н / М / Г', icon: BarChart3 },
  { id: 'ai', label: 'ИИ-АУДИТ', sub: 'ПСИХОПРОФИЛЬ', icon: Cpu },
  { id: 'settings', label: 'НАСТРОЙКИ', sub: 'API И ЛИМИТЫ', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  activeTask,
  nowMs,
  todaySpend,
  dailyLimit,
  currency,
  dreamsSummary,
  onEnterLockIn,
  onOpenAiCommand,
}) => {
  const now = new Date(nowMs);
  const nowSecOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const activeRemainingSec = activeTask
    ? Math.max(0, timeToMinutes(activeTask.end_time) * 60 - nowSecOfDay)
    : 0;

  const limitPct = dailyLimit > 0 ? Math.min(100, Math.round((todaySpend / dailyLimit) * 100)) : 0;
  const isOverLimit = todaySpend > dailyLimit;

  return (
    <aside className="hidden md:flex w-[242px] shrink-0 h-full bg-[#09090B] border-r border-[#27272A] flex-col select-none">
      {/* Brand header */}
      <div className="h-12 px-4 border-b border-[#27272A] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-2.5 h-2.5 bg-[#10B981] rounded-[2px]" />
          <span className="font-mono text-xs font-semibold tracking-[0.18em] text-zinc-100">
            MONOLITH
          </span>
        </div>
        <span className="font-mono text-[10px] text-zinc-500 border border-[#27272A] px-1.5 py-0.5 rounded-[2px]">
          {currency}
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-3 px-2.5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[4px] text-left transition-colors border ${
                active
                  ? 'bg-[#121215] border-[#27272A] text-zinc-100'
                  : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-[#121215]/50'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-[#10B981]' : 'text-zinc-500'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold tracking-wider truncate">
                  {item.label}
                </div>
                <div className="font-mono text-[10px] text-zinc-500 tracking-wide truncate">
                  {item.sub}
                </div>
              </div>
              {active && <span className="w-1 h-4 bg-[#10B981] rounded-[1px]" />}
            </button>
          );
        })}
      </nav>

      {/* Live Telemetry Footer */}
      <div className="p-3 border-t border-[#27272A] space-y-2">
        {/* Active Slot Telemetry */}
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-2.5">
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] tracking-wider text-zinc-500">
              {activeTask ? 'ТЕКУЩИЙ СЛОТ' : 'СЛОТ НЕАКТИВЕН'}
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                activeTask ? 'bg-[#10B981]' : 'bg-zinc-600'
              }`}
            />
          </div>
          {activeTask ? (
            <>
              <div className="text-xs text-zinc-200 font-medium truncate mb-1.5">
                {activeTask.title}
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-[#10B981] tabular-nums">
                  {formatCountdownSeconds(activeRemainingSec)}
                </span>
                <button
                  onClick={onEnterLockIn}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono font-semibold bg-[#18181B] hover:bg-[#10B981] hover:text-zinc-950 text-zinc-200 border border-[#27272A] rounded-[2px] transition-colors"
                >
                  <Lock className="w-2.5 h-2.5" />
                  LOCK-IN
                </button>
              </div>
            </>
          ) : (
            <div className="font-mono text-[11px] text-zinc-500">НЕТ АКТИВНОГО БЛОКА</div>
          )}
        </div>

        {/* Daily Budget Telemetry */}
        <div className="bg-[#121215] border border-[#27272A] rounded-[4px] p-2.5">
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] tracking-wider text-zinc-500">
              ДНЕВНОЙ ЛИМИТ
            </span>
            <span
              className={`font-mono text-[10px] tabular-nums ${
                isOverLimit ? 'text-[#EF4444]' : 'text-zinc-400'
              }`}
            >
              {limitPct}%
            </span>
          </div>
          <div className="font-mono text-xs tabular-nums text-zinc-200 mb-1.5">
            <span className={isOverLimit ? 'text-[#EF4444]' : 'text-zinc-100'}>
              {formatMoney(todaySpend, currency)}
            </span>
            <span className="text-zinc-500"> / {formatMoney(dailyLimit, currency)}</span>
          </div>
          <div className="h-1 bg-[#18181B] rounded-[1px] overflow-hidden">
            <div
              className={`h-full transition-all ${
                isOverLimit
                  ? 'bg-[#EF4444]'
                  : limitPct >= 85
                  ? 'bg-amber-500'
                  : 'bg-[#10B981]'
              }`}
              style={{ width: `${limitPct}%` }}
            />
          </div>
        </div>

        {/* Primary Dream quick motivation meter */}
        {dreamsSummary.primaryDream && (
          <button
            type="button"
            onClick={() => onSelectTab('finance')}
            className="w-full text-left bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] p-2.5 transition-colors"
          >
            <div className="flex items-center justify-between font-mono text-[10px] mb-0.5">
              <span className="text-[#10B981]">МЕЧТА</span>
              <span className="text-zinc-300 tabular-nums">
                {dreamsSummary.primaryProgressPct}%
              </span>
            </div>
            <div className="text-[11px] text-zinc-200 truncate mb-1">
              {dreamsSummary.primaryDream.title}
            </div>
            <div className="h-1 bg-[#18181B] rounded-[1px] overflow-hidden">
              <div
                className="h-full bg-[#10B981]"
                style={{ width: `${dreamsSummary.primaryProgressPct}%` }}
              />
            </div>
          </button>
        )}

        {/* AI Command Shortcut */}
        <button
          onClick={onOpenAiCommand}
          className="w-full flex items-center justify-between px-3 py-2 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[4px] text-xs text-zinc-300 transition-colors"
        >
          <span className="inline-flex items-center gap-2 font-mono text-[11px]">
            <Terminal className="w-3.5 h-3.5 text-[#10B981]" />
            ИИ-АНАЛИТИК
          </span>
          <kbd className="font-mono text-[10px] text-zinc-500 bg-[#09090B] border border-[#27272A] px-1.5 py-0.5 rounded-[2px]">
            Ctrl+K
          </kbd>
        </button>
      </div>
    </aside>
  );
};
