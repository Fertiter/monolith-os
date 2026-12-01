import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import type {
  AiAudit,
  AppSettings,
  BehavioralFactsSnapshot,
  DailyCheckin,
  FinanceSummary,
  Habit,
  MonthlyTaskMatrix,
  PeriodReport,
  PeriodType,
  Relapse,
  RollingHeatmapData,
  SavingsAndDreamsSummary,
  ScheduleWorkload,
  Task,
  Transaction,
  VulnerabilityMatrix,
  WeeklyTemplateSlot,
  WorkloadMode,
} from './types';
import { addDaysStr, getTodayStr, pad2 } from './utils/dates';
import { THEME_OPTIONS } from './utils/format';
import { Sidebar, type NavTab } from './components/layout/Sidebar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { TopBar } from './components/layout/TopBar';
import { MobileTodayView } from './components/today/MobileTodayView';
import { LockInOverlay } from './components/layout/LockInOverlay';
import { AiCommandModal } from './components/layout/AiCommandModal';
import { DisciplineHeatmapView } from './components/heatmap/DisciplineHeatmapView';
import { ScheduleView } from './components/schedule/ScheduleView';
import { HabitsView } from './components/habits/HabitsView';
import { FinanceView } from './components/finance/FinanceView';
import { ReportsView } from './components/reports/ReportsView';
import { AiAuditView } from './components/ai/AiAuditView';
import { SettingsView } from './components/settings/SettingsView';
import { OnboardingModal } from './components/onboarding/OnboardingModal';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'today' : 'heatmap'
  );
  const [syncingNow, setSyncingNow] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [scheduleDate, setScheduleDate] = useState(() => getTodayStr());
  const [workloadMode, setWorkloadMode] = useState<WorkloadMode>('DAY');
  const [habitsDate, setHabitsDate] = useState(() => getTodayStr());
  const [heatmapStartDate, setHeatmapStartDate] = useState(
    () => `${new Date().getFullYear()}-01-01`
  );
  const [matrixMonth, setMatrixMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  });
  const [reportPeriod, setReportPeriod] = useState<PeriodType>('WEEK');
  const [reportAnchorDate, setReportAnchorDate] = useState(() => getTodayStr());
  const [financeRangeDays, setFinanceRangeDays] = useState(90);

  const [rollingHeatmap, setRollingHeatmap] = useState<RollingHeatmapData>({
    startDate: `${new Date().getFullYear()}-01-01`,
    endDate: `${new Date().getFullYear()}-12-31`,
    idealDays: 0,
    failedDays: 0,
    trackedDays: 0,
    totalDaysInRange: 365,
    currentStreak: 0,
    longestStreak: 0,
    days: [],
  });
  const [monthlyMatrix, setMonthlyMatrix] = useState<MonthlyTaskMatrix>({
    month: `${new Date().getFullYear()}-${pad2(new Date().getMonth() + 1)}`,
    daysInMonth: 30,
    rows: [],
    dailyTotals: [],
  });
  const [dreamsSummary, setDreamsSummary] = useState<SavingsAndDreamsSummary>({
    savingsTotal: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
    avgMonthlySavings: 0,
    wasteLast30d: 0,
    dreams: [],
    primaryDream: null,
    primaryProgressPct: 0,
    primaryRemainingAmount: 0,
    estimatedMonthsLeft: null,
    wasteDelayDays: 0,
    operations: [],
  });

  const [todayTasks, setTodayTasks] = useState<Task[]>([]);
  const [scheduleTasks, setScheduleTasks] = useState<Task[]>([]);
  const [scheduleWorkload, setScheduleWorkload] = useState<ScheduleWorkload | null>(null);
  const [weeklyTemplate, setWeeklyTemplate] = useState<WeeklyTemplateSlot[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [relapses, setRelapses] = useState<Relapse[]>([]);
  const [vulnerability, setVulnerability] = useState<VulnerabilityMatrix>({
    grid: Array.from({ length: 7 }, () => Array(24).fill(0)),
    maxCount: 0,
    totalRelapses: 0,
    peakWindow: 'НЕТ ДАННЫХ',
    topTriggers: [],
    timeOfDayBreakdown: [],
  });
  const [financeSummary, setFinanceSummary] = useState<FinanceSummary>({
    balance: 0,
    todayExpense: 0,
    todayWaste: 0,
    todayIncome: 0,
    dailyLimit: 85,
    burnRate30d: 0,
    savingsRateMonth: 0,
    monthIncome: 0,
    monthExpense: 0,
    monthWaste: 0,
    capitalSeries: [],
    categoryBreakdown: [],
  });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [periodReport, setPeriodReport] = useState<PeriodReport | null>(null);
  const [settings, setSettings] = useState<AppSettings>({
    daily_spend_limit: 85,
    starting_balance: 0,
    currency_symbol: 'BYN',
    heatmap_start_date: `${new Date().getFullYear()}-01-01`,
    onboarding_completed: false,
    user_name: '',
    user_age: 25,
    user_occupation: '',
    wake_time: '06:30',
    sleep_time: '23:30',
    ai_provider: 'gemini',
    ai_api_key: '',
    ai_base_url: 'https://api.openai.com/v1',
    ai_model: 'gemini-4-hydrogen',
    strict_mode: true,
    notifications_enabled: true,
    minimize_to_tray: true,
    auto_apply_weekly_template: true,
    day_start_hour: 5,
    day_end_hour: 23,
    ui_theme: 'obsidian',
    ui_compact: false,
    sync_device_id: '',
    sync_role: 'PC',
    sync_tg_bot_token: '',
    sync_tg_pc_channel_id: '',
    sync_tg_android_channel_id: '',
    sync_secret_key: '',
    sync_auto_enabled: true,
    sync_last_at: '',
    sync_last_status: '',
    sync_last_remote_file_id: '',
    settings_updated_at: '',
  });
  const [audits, setAudits] = useState<AiAudit[]>([]);
  const [snapshot, setSnapshot] = useState<BehavioralFactsSnapshot | null>(null);
  const [todayCheckin, setTodayCheckin] = useState<DailyCheckin | null>(null);
  const [recentCheckins, setRecentCheckins] = useState<DailyCheckin[]>([]);

  const [lockInTask, setLockInTask] = useState<Task | null>(null);
  const [lockInOpen, setLockInOpen] = useState(false);
  const [aiCommandOpen, setAiCommandOpen] = useState(false);
  const [forceTourOpen, setForceTourOpen] = useState(false);
  const [onboardingDeferred, setOnboardingDeferred] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const loadSeqRef = useRef(0);
  const todayTasksRef = useRef<Task[]>([]);
  todayTasksRef.current = todayTasks;
  const lastDayRef = useRef(getTodayStr());

  const loadAll = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    try {
      const today = getTodayStr();
      const cfg = await window.monolith.getSettings();
      const effectiveStart = heatmapStartDate || cfg.heatmap_start_date;

      const [
        hmRolling,
        mMatrix,
        drmSum,
        tToday,
        tSel,
        wl,
        hab,
        rel,
        vuln,
        finSum,
        txs,
        rep,
        aud,
        snap,
        cToday,
        cRecent,
        wTpl,
      ] = await Promise.all([
        window.monolith.getRollingHeatmap(effectiveStart),
        window.monolith.getMonthlyTaskMatrix(matrixMonth),
        window.monolith.getSavingsAndDreams(),
        window.monolith.getTasksByDate(today),
        window.monolith.getTasksByDate(scheduleDate),
        window.monolith.getScheduleWorkload(workloadMode, scheduleDate),
        window.monolith.getHabits(habitsDate),
        window.monolith.getRelapses(30),
        window.monolith.getVulnerabilityMatrix(),
        window.monolith.getFinanceSummary(financeRangeDays),
        window.monolith.getTransactions({ limit: 150 }),
        window.monolith.getPeriodReport(reportPeriod, reportAnchorDate),
        window.monolith.getAiAudits(),
        window.monolith.getBehavioralSnapshot(),
        window.monolith.getCheckinByDate(today),
        window.monolith.getRecentCheckins(30),
        window.monolith.getWeeklyTemplate(),
      ]);

      if (seq !== loadSeqRef.current) return;

      setRollingHeatmap(hmRolling);
      setMonthlyMatrix(mMatrix);
      setDreamsSummary(drmSum);
      setTodayTasks(tToday);
      setScheduleTasks(tSel);
      setScheduleWorkload(wl);
      setWeeklyTemplate(wTpl);
      setHabits(hab);
      setRelapses(rel);
      setVulnerability(vuln);
      setFinanceSummary(finSum);
      setTransactions(txs);
      setPeriodReport(rep);
      setSettings(cfg);
      setAudits(aud);
      setSnapshot(snap);
      setTodayCheckin(cToday);
      setRecentCheckins(cRecent);
    } catch {
      // Keep last known good UI state on transient error
    } finally {
      if (seq === loadSeqRef.current) {
        setBootLoading(false);
      }
    }
  }, [
    heatmapStartDate,
    matrixMonth,
    scheduleDate,
    workloadMode,
    habitsDate,
    financeRangeDays,
    reportPeriod,
    reportAnchorDate,
  ]);

  // Sync theme, density, and meta theme-color globally
  useEffect(() => {
    const theme = settings.ui_theme || 'obsidian';
    const density = settings.ui_compact ? 'compact' : 'normal';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.density = density;
    document.documentElement.classList.toggle('dark', theme !== 'paper');
    const meta = THEME_OPTIONS.find((t) => t.id === theme) || THEME_OPTIONS[0];
    const metaTag = document.querySelector('meta[name="theme-color"]');
    if (metaTag) metaTag.setAttribute('content', meta.bg);
  }, [settings.ui_theme, settings.ui_compact]);

  // Hide mobile bottom navigation while soft keyboard or text input is focused on narrow screens
  useEffect(() => {
    const isTextControl = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
      if (el instanceof HTMLInputElement) {
        return !['checkbox', 'radio', 'button', 'submit', 'file', 'range'].includes(el.type);
      }
      return el.isContentEditable;
    };
    const onFocusIn = (e: FocusEvent) => {
      if (window.innerWidth < 768 && isTextControl(e.target)) {
        setKeyboardOpen(true);
      }
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        if (!isTextControl(document.activeElement)) {
          setKeyboardOpen(false);
        }
      }, 80);
    };
    const onViewportResize = () => {
      const vv = window.visualViewport;
      if (!vv || window.innerWidth >= 768) {
        setKeyboardOpen(false);
        return;
      }
      if (window.innerHeight - vv.height > 150) {
        setKeyboardOpen(true);
      } else if (!isTextControl(document.activeElement)) {
        setKeyboardOpen(false);
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.visualViewport?.addEventListener('resize', onViewportResize);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
    };
  }, []);

  useEffect(() => {
    window.monolith
      .getSettings()
      .then((cfg) => {
        if (cfg.heatmap_start_date) {
          setHeatmapStartDate(cfg.heatmap_start_date);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadAllRef = useRef(loadAll);
  loadAllRef.current = loadAll;

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      const curDay = getTodayStr(new Date(now));
      if (curDay !== lastDayRef.current) {
        const prevDay = lastDayRef.current;
        lastDayRef.current = curDay;
        setScheduleDate((d) => (d === prevDay ? curDay : d));
        setHabitsDate((d) => (d === prevDay ? curDay : d));
        setReportAnchorDate((d) => (d === prevDay ? curDay : d));
        void loadAllRef.current();
      }
    }, 1000);
    const strictTimer = setInterval(async () => {
      try {
        const res = await window.monolith.tickStrictMode();
        if (res.changed) {
          void loadAllRef.current();
        }
      } catch {
        // ignore transient strict tick failure
      }
    }, 5000);
    const unsubState = window.monolith.onStateChanged(() => {
      void loadAllRef.current();
    });
    const unsubLock = window.monolith.onQuickLockInTrigger(() => {
      const active = todayTasksRef.current.find((t) => t.status === 'ACTIVE') || null;
      if (active) {
        setLockInTask(active);
        setLockInOpen(true);
        window.monolith.toggleFullscreenLockIn(true);
      }
    });
    return () => {
      clearInterval(timer);
      clearInterval(strictTimer);
      unsubState();
      unsubLock();
    };
  }, []);

  const activeModalStateRef = useRef({
    aiCommandOpen: false,
    lockInOpen: false,
    activeTab: 'heatmap' as NavTab,
  });
  activeModalStateRef.current = { aiCommandOpen, lockInOpen, activeTab };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAiCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let removeBack: (() => void) | null = null;
    if (Capacitor.isNativePlatform()) {
      const subPromise = CapApp.addListener('backButton', () => {
        const backEvent = new CustomEvent('monolith:hardware-back', { cancelable: true });
        const notCanceled = window.dispatchEvent(backEvent);
        if (!notCanceled) return;

        const cur = activeModalStateRef.current;
        if (cur.aiCommandOpen) {
          setAiCommandOpen(false);
          return;
        }
        if (cur.lockInOpen) {
          setLockInOpen(false);
          setLockInTask(null);
          void window.monolith.toggleFullscreenLockIn(false);
          return;
        }
        if (cur.activeTab !== 'today') {
          setActiveTab('today');
          return;
        }
        void CapApp.minimizeApp().catch(() => CapApp.exitApp());
      });
      removeBack = () => {
        void subPromise.then((h) => h.remove());
      };
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      removeBack?.();
    };
  }, []);

  const handleCycleTheme = async () => {
    const idx = THEME_OPTIONS.findIndex((t) => t.id === (settings.ui_theme || 'obsidian'));
    const nextTheme = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length].id;
    setSettings((prev) => ({ ...prev, ui_theme: nextTheme }));
    try {
      await window.monolith.updateSettings({ ui_theme: nextTheme });
    } catch {
      // ignore
    }
  };

  const activeTask = todayTasks.find((t) => t.status === 'ACTIVE') || null;

  const enterLockIn = (taskOverride?: Task) => {
    const target = taskOverride || activeTask;
    if (!target) return;
    setLockInTask(target);
    setLockInOpen(true);
    window.monolith.toggleFullscreenLockIn(true);
  };

  const exitLockIn = () => {
    setLockInOpen(false);
    setLockInTask(null);
    window.monolith.toggleFullscreenLockIn(false);
  };

  const handleCompleteLockedTask = async (taskId: number) => {
    await window.monolith.updateTask(taskId, { status: 'DONE' });
    await loadAll();
  };

  const handleChangeHeatmapStart = async (newStart: string) => {
    setHeatmapStartDate(newStart);
    await window.monolith.updateSettings({ heatmap_start_date: newStart });
  };

  const handleCompleteOnboarding = async (payload: {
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
  }) => {
    await window.monolith.updateSettings({
      onboarding_completed: true,
      user_name: payload.user_name,
      user_age: payload.user_age,
      user_occupation: payload.user_occupation,
      wake_time: payload.wake_time,
      sleep_time: payload.sleep_time,
      currency_symbol: payload.currency_symbol,
      daily_spend_limit: payload.daily_spend_limit,
      starting_balance: payload.starting_balance,
    });

    if (payload.dreamTitle && payload.dreamTarget && payload.dreamTarget > 0) {
      let targetDreamId: number | null = null;
      if (dreamsSummary.primaryDream) {
        const updated = await window.monolith.updateDream(dreamsSummary.primaryDream.id, {
          title: payload.dreamTitle,
          target_amount: payload.dreamTarget,
          motivation_note: payload.dreamNote ?? '',
          is_primary: true,
        });
        targetDreamId = updated.id;
      } else {
        const created = await window.monolith.createDream({
          title: payload.dreamTitle,
          target_amount: payload.dreamTarget,
          motivation_note: payload.dreamNote,
          is_primary: true,
        });
        targetDreamId = created.id;
      }

      if (payload.initialSavings && payload.initialSavings > 0 && targetDreamId) {
        await window.monolith.createSavingsOperation({
          date: getTodayStr(),
          type: 'DEPOSIT',
          amount: payload.initialSavings,
          purpose: 'Стартовый резерв на цель',
          dream_id: targetDreamId,
          deduct_from_balance: false,
        });
      }
    }

    setForceTourOpen(false);
    setOnboardingDeferred(false);
    await loadAll();
  };

  const handleStepReportPeriod = (dir: -1 | 1) => {
    if (reportPeriod === 'DAY') {
      setReportAnchorDate((d) => addDaysStr(d, dir));
    } else if (reportPeriod === 'WEEK') {
      setReportAnchorDate((d) => addDaysStr(d, dir * 7));
    } else if (reportPeriod === 'MONTH') {
      setReportAnchorDate((d) => {
        const [y, m] = d.split('-').map(Number);
        const dt = new Date(y, m - 1 + dir, 15);
        return getTodayStr(dt);
      });
    } else {
      setReportAnchorDate((d) => {
        const [y, m, day] = d.split('-').map(Number);
        const dt = new Date(y + dir, m - 1, day);
        return getTodayStr(dt);
      });
    }
  };

  const showOnboarding =
    !bootLoading && (forceTourOpen || (!settings.onboarding_completed && !onboardingDeferred));
  const syncConfigured = Boolean(
    settings.sync_tg_bot_token?.trim() &&
      settings.sync_tg_pc_channel_id?.trim() &&
      settings.sync_tg_android_channel_id?.trim() &&
      settings.sync_secret_key?.trim()
  );

  const handleManualSync = async () => {
    setSyncingNow(true);
    try {
      await window.monolith.syncNow('MANUAL');
      await loadAll();
    } finally {
      setSyncingNow(false);
    }
  };

  const handleJumpToSync = async () => {
    // Keep DB onboarding_completed untouched so remote PC profile wins upon QR sync
    setOnboardingDeferred(true);
    setForceTourOpen(false);
    setActiveTab('settings');
    window.setTimeout(() => {
      document.getElementById('tg-sync-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  return (
    <div className="h-[100dvh] w-screen bg-[#09090B] text-zinc-100 flex overflow-hidden">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeTask={activeTask}
        nowMs={nowMs}
        todaySpend={financeSummary.todayExpense}
        dailyLimit={settings.daily_spend_limit}
        currency={settings.currency_symbol}
        dreamsSummary={dreamsSummary}
        onEnterLockIn={() => enterLockIn()}
        onOpenAiCommand={() => setAiCommandOpen(true)}
      />

      <div className="flex-1 min-w-0 flex flex-col h-full">
        <TopBar
          activeTab={activeTab}
          nowMs={nowMs}
          activeTask={activeTask}
          userName={settings.user_name}
          userAge={settings.user_age}
          uiTheme={settings.ui_theme}
          onCycleTheme={handleCycleTheme}
          syncConfigured={syncConfigured}
          syncStatus={settings.sync_last_status}
          syncingNow={syncingNow}
          onTriggerSync={handleManualSync}
          onEnterLockIn={() => enterLockIn()}
          onOpenAiCommand={() => setAiCommandOpen(true)}
          onRefresh={loadAll}
        />

        <main className="flex-1 overflow-y-auto p-3.5 md:p-5 lg:p-6">
          {bootLoading ? (
            <div className="h-full flex items-center justify-center font-mono text-xs text-zinc-500">
              ИНИЦИАЛИЗАЦИЯ SQLITE ТЕЛЕМЕТРИИ...
            </div>
          ) : (
            <div className="w-full max-w-[1780px] mx-auto">
              {activeTab === 'today' && (
                <MobileTodayView
                  todayTasks={todayTasks}
                  habits={habits}
                  financeSummary={financeSummary}
                  dreamsSummary={dreamsSummary}
                  todayCheckin={todayCheckin}
                  recentCheckins={recentCheckins}
                  settings={settings}
                  nowMs={nowMs}
                  activeTask={activeTask}
                  onEnterLockIn={(t) => enterLockIn(t)}
                  onNavigate={setActiveTab}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === 'heatmap' && (
                <DisciplineHeatmapView
                  heatmapData={rollingHeatmap}
                  monthlyMatrix={monthlyMatrix}
                  dreamsSummary={dreamsSummary}
                  currency={settings.currency_symbol}
                  onChangeStartDate={handleChangeHeatmapStart}
                  onChangeMatrixMonth={setMatrixMonth}
                  onToggleMatrixCell={async (habitId, date) => {
                    await window.monolith.togglePositiveHabit(habitId, date);
                    await loadAll();
                  }}
                  onAddMatrixTask={async (name) => {
                    await window.monolith.createHabit({ name, type: 'POSITIVE' });
                    await loadAll();
                  }}
                  onDeleteMatrixTask={async (habitId) => {
                    await window.monolith.deleteHabit(habitId);
                    await loadAll();
                  }}
                  onInspectDate={(date) => {
                    setScheduleDate(date);
                    setWorkloadMode('DAY');
                    setActiveTab('schedule');
                  }}
                  onOpenDreams={() => setActiveTab('finance')}
                />
              )}

              {activeTab === 'schedule' && (
                <ScheduleView
                  selectedDate={scheduleDate}
                  onChangeDate={setScheduleDate}
                  tasks={scheduleTasks}
                  workload={scheduleWorkload}
                  workloadMode={workloadMode}
                  onChangeWorkloadMode={setWorkloadMode}
                  weeklyTemplate={weeklyTemplate}
                  autoApplyWeeklyTemplate={settings.auto_apply_weekly_template}
                  nowMs={nowMs}
                  strictModeGlobal={settings.strict_mode}
                  onRefresh={loadAll}
                  onEnterLockIn={(t) => enterLockIn(t)}
                />
              )}

              {activeTab === 'habits' && (
                <HabitsView
                  habits={habits}
                  selectedDate={habitsDate}
                  onChangeDate={setHabitsDate}
                  relapses={relapses}
                  matrix={vulnerability}
                  nowMs={nowMs}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === 'finance' && (
                <FinanceView
                  summary={financeSummary}
                  dreamsSummary={dreamsSummary}
                  transactions={transactions}
                  currency={settings.currency_symbol}
                  rangeDays={financeRangeDays}
                  onChangeRangeDays={setFinanceRangeDays}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsView
                  period={reportPeriod}
                  anchorDate={reportAnchorDate}
                  report={periodReport}
                  recentCheckins={recentCheckins}
                  currency={settings.currency_symbol}
                  onChangePeriod={setReportPeriod}
                  onStepPeriod={handleStepReportPeriod}
                />
              )}

              {activeTab === 'ai' && (
                <AiAuditView
                  audits={audits}
                  snapshot={snapshot}
                  currency={settings.currency_symbol}
                  onRunAudit={async (pt) => {
                    await window.monolith.runAiAudit(pt);
                    await loadAll();
                  }}
                  onOpenSettings={() => setActiveTab('settings')}
                  onOpenAiCommand={() => setAiCommandOpen(true)}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={settings}
                  onSaved={loadAll}
                  onReplayOnboarding={() => {
                    setOnboardingDeferred(false);
                    setForceTourOpen(true);
                  }}
                />
              )}
            </div>
          )}
        </main>

        <MobileBottomNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          hasActiveTask={Boolean(activeTask)}
          onEnterLockIn={() => enterLockIn()}
          onOpenAiCommand={() => setAiCommandOpen(true)}
          syncConfigured={syncConfigured}
          uiTheme={settings.ui_theme}
          onCycleTheme={handleCycleTheme}
          hiddenByKeyboard={keyboardOpen}
        />
      </div>

      {lockInOpen && (
        <LockInOverlay
          task={lockInTask}
          nowMs={nowMs}
          onComplete={handleCompleteLockedTask}
          onExit={exitLockIn}
        />
      )}

      <AiCommandModal
        open={aiCommandOpen}
        onClose={() => setAiCommandOpen(false)}
        onNavigateToAudit={() => setActiveTab('ai')}
        currency={settings.currency_symbol}
      />

      <OnboardingModal
        open={showOnboarding}
        settings={settings}
        primaryDream={dreamsSummary.primaryDream}
        onComplete={handleCompleteOnboarding}
        onJumpToSync={handleJumpToSync}
      />
    </div>
  );
}

export default App;
