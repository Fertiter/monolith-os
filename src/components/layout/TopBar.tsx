import React from 'react';
import { Lock, Palette, Radio, RefreshCw, Terminal } from 'lucide-react';
import type { NavTab } from './Sidebar';
import type { Task, UiTheme } from '../../types';
import { formatCountdownSeconds, getTodayStr, pad2, timeToMinutes } from '../../utils/dates';
import { THEME_OPTIONS } from '../../utils/format';

interface TopBarProps {
  activeTab: NavTab;
  nowMs: number;
  activeTask: Task | null;
  userName?: string;
  userAge?: number;
  uiTheme?: UiTheme;
  onCycleTheme?: () => void;
  syncConfigured?: boolean;
  syncStatus?: string;
  syncingNow?: boolean;
  onTriggerSync?: () => void;
  onEnterLockIn: () => void;
  onOpenAiCommand: () => void;
  onRefresh: () => void;
}

const TITLES: Record<NavTab, string> = {
  today: 'СЕГОДНЯ // ОПЕРАТИВНЫЙ ПУЛЬТ',
  heatmap: 'МАТРИЦА ДИСЦИПЛИНЫ // ГОДОВОЕ ОКНО И ТРЕКЕР МЕСЯЦА',
  schedule: 'РАСПИСАНИЕ // ЖЕСТКИЙ ТАЙМ-БЛОКИНГ',
  habits: 'ПРИВЫЧКИ И ПРОТОКОЛ ИСКОРЕНЕНИЯ',
  finance: 'ЛИЧНЫЙ БАНК // КАПИТАЛ, НАКОПЛЕНИЯ И МЕЧТА',
  reports: 'ОТЧЕТНОСТЬ // ДЕНЬ · НЕДЕЛЯ · МЕСЯЦ · ГОД',
  ai: 'ИИ-АНАЛИТИК // АУДИТ ХАРАКТЕРА',
  settings: 'НАСТРОЙКИ // ВАЛЮТА, ИИ И TELEGRAM SYNC',
};

const SHORT_TITLES: Record<NavTab, string> = {
  today: 'MONOLITH · СЕГОДНЯ',
  heatmap: 'МАТРИЦА',
  schedule: 'РАСПИСАНИЕ',
  habits: 'ПРИВЫЧКИ',
  finance: 'ЛИЧНЫЙ БАНК',
  reports: 'ОТЧЁТЫ',
  ai: 'ИИ-АУДИТ',
  settings: 'НАСТРОЙКИ',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  nowMs,
  activeTask,
  userName,
  userAge,
  uiTheme = 'obsidian',
  onCycleTheme,
  syncConfigured,
  syncStatus,
  syncingNow,
  onTriggerSync,
  onEnterLockIn,
  onOpenAiCommand,
  onRefresh,
}) => {
  const now = new Date(nowMs);
  const timeStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
  const shortTimeStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const dateStr = getTodayStr(now);
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const remSec = activeTask
    ? Math.max(0, timeToMinutes(activeTask.end_time) * 60 - nowSec)
    : 0;

  return (
    <header className="min-h-12 pt-[env(safe-area-inset-top)] shrink-0 bg-[#09090B] border-b border-[#27272A] px-3 md:px-5 flex items-center justify-between gap-2 select-none">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="md:hidden w-2 h-2 bg-[#10B981] rounded-[2px] shrink-0" />
        <h1 className="md:hidden font-mono text-[11px] font-semibold tracking-[0.12em] text-zinc-100 truncate">
          {SHORT_TITLES[activeTab]}
        </h1>
        <h1 className="hidden md:block font-mono text-xs font-semibold tracking-[0.12em] text-zinc-200 truncate">
          {TITLES[activeTab]}
        </h1>
        {userName && (
          <span className="hidden lg:inline-flex items-center px-2 py-0.5 bg-[#121215] border border-[#27272A] rounded-[2px] font-mono text-[10px] text-zinc-400 shrink-0">
            {userName} · {userAge} ЛЕТ
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
        {activeTask && (
          <button
            onClick={onEnterLockIn}
            className="hidden md:inline-flex items-center gap-2 px-2.5 py-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-[11px] font-mono text-zinc-200 transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            <span className="truncate max-w-[180px] font-sans text-xs">{activeTask.title}</span>
            <span className="text-[#10B981] tabular-nums font-semibold">
              {formatCountdownSeconds(remSec)}
            </span>
            <Lock className="w-3 h-3 text-zinc-400" />
          </button>
        )}

        {onTriggerSync && (
          <button
            onClick={onTriggerSync}
            disabled={syncingNow || !syncConfigured}
            className={`inline-flex items-center gap-1.5 px-2 py-1 border rounded-[3px] font-mono text-[10px] transition-colors ${
              syncConfigured
                ? 'bg-[#121215] hover:bg-[#18181B] border-[#27272A] text-zinc-200'
                : 'bg-[#121215] border-[#27272A] text-zinc-500 opacity-70'
            }`}
            title={syncStatus || (syncConfigured ? 'Синхронизировать с Telegram' : 'Telegram Sync не настроен')}
          >
            <Radio
              className={`w-3 h-3 ${
                syncingNow
                  ? 'animate-pulse text-[#10B981]'
                  : !syncConfigured
                  ? 'text-zinc-500'
                  : syncStatus?.startsWith('ОШИБКА')
                  ? 'text-[#EF4444]'
                  : syncStatus?.includes('QR')
                  ? 'text-amber-400'
                  : 'text-[#10B981]'
              }`}
            />
            <span className="hidden sm:inline">SYNC</span>
          </button>
        )}

        {onCycleTheme && (
          <button
            type="button"
            onClick={onCycleTheme}
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[10px] text-zinc-300 transition-colors"
            title="Переключить тему интерфейса"
          >
            <Palette className="w-3 h-3 text-[#10B981]" />
            <span>{THEME_OPTIONS.find((t) => t.id === uiTheme)?.label || 'OBSIDIAN'}</span>
          </button>
        )}

        <button
          onClick={onOpenAiCommand}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] font-mono text-[11px] text-zinc-300 transition-colors"
          title="ИИ-аналитик (Ctrl+K)"
        >
          <Terminal className="w-3 h-3 text-[#10B981]" />
          <span>Ctrl+K</span>
        </button>

        <button
          onClick={onRefresh}
          className="p-1.5 bg-[#121215] hover:bg-[#18181B] border border-[#27272A] rounded-[3px] text-zinc-400 hover:text-zinc-200 transition-colors"
          title="Обновить данные"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>

        <div className="hidden sm:block h-4 w-[1px] bg-[#27272A]" />

        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
          <span className="hidden sm:inline text-zinc-500">{dateStr}</span>
          <span className="hidden sm:inline text-zinc-100 font-semibold">{timeStr}</span>
          <span className="sm:hidden text-zinc-100 font-semibold text-[11px]">{shortTimeStr}</span>
        </div>
      </div>
    </header>
  );
};
