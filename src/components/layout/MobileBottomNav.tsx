import React, { useState } from 'react';
import {
  BarChart3,
  Clock,
  Cpu,
  LayoutGrid,
  Lock,
  MoreHorizontal,
  Palette,
  Settings,
  ShieldAlert,
  Terminal,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import type { NavTab } from './Sidebar';
import type { UiTheme } from '../../types';
import { THEME_OPTIONS } from '../../utils/format';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  hasActiveTask: boolean;
  onEnterLockIn: () => void;
  onOpenAiCommand: () => void;
  syncConfigured: boolean;
  uiTheme?: UiTheme;
  onCycleTheme?: () => void;
  hiddenByKeyboard?: boolean;
}

const PRIMARY_TABS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: 'СЕГОДНЯ', icon: Zap },
  { id: 'schedule', label: 'СЛОТЫ', icon: Clock },
  { id: 'habits', label: 'ПРИВЫЧКИ', icon: ShieldAlert },
  { id: 'finance', label: 'БАНК', icon: Wallet },
];

const EXTRA_TABS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'heatmap', label: 'МАТРИЦА ДИСЦИПЛИНЫ', icon: LayoutGrid },
  { id: 'reports', label: 'ОТЧЁТЫ (Д/Н/М/Г)', icon: BarChart3 },
  { id: 'ai', label: 'ИИ-АУДИТ ХАРАКТЕРА', icon: Cpu },
  { id: 'settings', label: 'НАСТРОЙКИ И TELEGRAM SYNC', icon: Settings },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  hasActiveTask,
  onEnterLockIn,
  onOpenAiCommand,
  syncConfigured,
  uiTheme = 'obsidian',
  onCycleTheme,
  hiddenByKeyboard = false,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const isExtraActive = ['heatmap', 'reports', 'ai', 'settings'].includes(activeTab);
  const currentThemeObj = THEME_OPTIONS.find((t) => t.id === uiTheme) || THEME_OPTIONS[0];

  return (
    <>
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/70 flex flex-col justify-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="bg-[#121215] border-t border-[#27272A] rounded-t-[10px] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#27272A]">
              <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-zinc-400">
                РАЗДЕЛЫ СИСТЕМЫ
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-1 text-zinc-500 hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {EXTRA_TABS.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(t.id);
                      setMoreOpen(false);
                    }}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-[4px] border font-mono text-xs ${
                      active
                        ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                        : 'bg-[#09090B] border-[#27272A] text-zinc-200'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {t.label}
                    </span>
                    {t.id === 'settings' && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          syncConfigured ? 'bg-[#10B981]' : 'bg-zinc-600'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#27272A]">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenAiCommand();
                }}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-[#09090B] border border-[#27272A] rounded-[4px] font-mono text-[11px] text-zinc-200"
              >
                <Terminal className="w-3.5 h-3.5 text-[#10B981]" />
                ИИ-КОНСОЛЬ
              </button>
              <button
                type="button"
                disabled={!hasActiveTask}
                onClick={() => {
                  setMoreOpen(false);
                  onEnterLockIn();
                }}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-[#10B981]/15 disabled:opacity-40 border border-[#10B981]/50 rounded-[4px] font-mono text-[11px] text-[#10B981]"
              >
                <Lock className="w-3.5 h-3.5" />
                LOCK-IN
              </button>
            </div>

            {onCycleTheme && (
              <button
                type="button"
                onClick={onCycleTheme}
                className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[#09090B] border border-[#27272A] rounded-[4px] font-mono text-[11px] text-zinc-200"
              >
                <span className="inline-flex items-center gap-2">
                  <Palette className="w-3.5 h-3.5 text-[#10B981]" />
                  ТЕМА ИНТЕРФЕЙСА
                </span>
                <span className="text-[#10B981] font-semibold">{currentThemeObj.label}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {!hiddenByKeyboard && (
        <nav className="md:hidden shrink-0 bg-[#09090B] border-t border-[#27272A] pb-[env(safe-area-inset-bottom)] select-none z-30">
          <div className="grid grid-cols-5 h-14">
            {PRIMARY_TABS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                    active ? 'text-[#10B981]' : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="font-mono text-[9px] font-semibold tracking-wider">
                    {item.label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
                isExtraActive || moreOpen ? 'text-[#10B981]' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
              <span className="font-mono text-[9px] font-semibold tracking-wider">ЕЩЁ</span>
              {!syncConfigured && (
                <span className="absolute top-2 right-4 w-1.5 h-1.5 rounded-full bg-amber-400" />
              )}
            </button>
          </div>
        </nav>
      )}
    </>
  );
};
