export type TaskStatus = 'PENDING' | 'ACTIVE' | 'DONE' | 'FAILED';

export interface Task {
  id: number;
  title: string;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  status: TaskStatus;
  strict_locked: number; // 0 | 1
  category: string;
  notes: string;
  completed_at: string | null;
  created_at: string;
  template_sync_id?: string | null;
  sync_id?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface WeeklyTemplateSlot {
  id: number;
  day_of_week: number; // 0 = ПН .. 6 = ВС
  title: string;
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  category: string;
  notes: string;
  strict_locked: number; // 0 | 1
  active: number; // 0 | 1
  created_at: string;
  sync_id?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export type HabitType = 'POSITIVE' | 'NEGATIVE';

export interface Habit {
  id: number;
  name: string;
  type: HabitType;
  target_frequency: string;
  counter_action: string;
  clean_since: string | null;
  best_clean_seconds: number;
  active: number;
  created_at: string;
  completed_today?: boolean;
  streak_days?: number;
  best_streak_days?: number;
  total_done_count?: number;
  month_rate?: number;
  recent_days?: { date: string; completed: boolean }[];
  relapse_count_30d?: number;
  relapse_count_total?: number;
  urge_defeats_count?: number;
}

export type RelapseTrigger =
  | 'Стресс'
  | 'Усталость'
  | 'Скука'
  | 'Окружение'
  | 'Позднее время';

export type TimeOfDay = 'Утро' | 'День' | 'Вечер' | 'Ночь';

export interface Relapse {
  id: number;
  habit_id: number;
  habit_name?: string;
  occurred_at: string;
  date: string;
  hour_of_day: number;
  day_of_week: number;
  time_of_day: TimeOfDay;
  trigger: RelapseTrigger;
  counter_action_used: string;
  previous_clean_seconds: number;
}

export type TransactionType = 'INCOME' | 'EXPENSE';
export type NecessityTag = 'ESSENTIAL' | 'WASTE' | 'INVESTMENT' | 'INCOME';

export interface Transaction {
  id: number;
  date: string;
  timestamp: string;
  type: TransactionType;
  amount: number;
  category: string;
  necessity: NecessityTag;
  description: string;
}

export type DayVerdict = 'IDEAL' | 'FAILED' | 'NODATA';

export interface DaySummary {
  date: string;
  totalTasks: number;
  doneTasks: number;
  failedTasks: number;
  taskCompletionPct: number;
  relapseCount: number;
  positiveDone: number;
  positiveTotal: number;
  totalExpense: number;
  wasteExpense: number;
  investmentExpense?: number;
  totalIncome: number;
  dailyLimit: number;
  status: DayVerdict;
  failReasons: string[];
}

export interface YearHeatmapData {
  year: number;
  idealDays: number;
  failedDays: number;
  trackedDays: number;
  totalDaysInYear: number;
  currentStreak: number;
  longestStreak: number;
  days: DaySummary[];
}

export interface RollingHeatmapData {
  startDate: string;
  endDate: string;
  idealDays: number;
  failedDays: number;
  trackedDays: number;
  totalDaysInRange: number;
  currentStreak: number;
  longestStreak: number;
  days: DaySummary[];
}

export interface MonthlyTaskRow {
  habitId: number;
  name: string;
  streakDays: number;
  doneCount: number;
  trackableDays: number;
  ratePct: number;
  cells: {
    day: number;
    date: string;
    completed: boolean;
    isFuture: boolean;
  }[];
}

export interface MonthlyTaskMatrix {
  month: string; // YYYY-MM
  daysInMonth: number;
  rows: MonthlyTaskRow[];
  dailyTotals: {
    day: number;
    date: string;
    habitDone: number;
    habitTotal: number;
    habitPct: number;
    taskPct: number;
    verdict: DayVerdict;
    isFuture: boolean;
  }[];
}

export interface Dream {
  id: number;
  title: string;
  target_amount: number;
  deadline: string;
  motivation_note: string;
  is_primary: number;
  achieved: number;
  created_at: string;
}

export interface SavingsOperation {
  id: number;
  date: string;
  timestamp: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  amount: number;
  purpose: string;
  dream_id: number | null;
  dream_title?: string | null;
  affects_balance: number;
}

export interface SavingsAndDreamsSummary {
  savingsTotal: number;
  totalDeposited: number;
  totalWithdrawn: number;
  avgMonthlySavings: number;
  wasteLast30d: number;
  dreams: Dream[];
  primaryDream: Dream | null;
  primaryProgressPct: number;
  primaryRemainingAmount: number;
  estimatedMonthsLeft: number | null;
  wasteDelayDays: number;
  operations: SavingsOperation[];
}

export interface FinanceSummary {
  balance: number;
  todayExpense: number;
  todayWaste: number;
  todayIncome: number;
  dailyLimit: number;
  burnRate30d: number;
  savingsRateMonth: number;
  monthIncome: number;
  monthExpense: number;
  monthWaste: number;
  capitalSeries: { date: string; balance: number; dailyNet: number }[];
  categoryBreakdown: {
    category: string;
    total: number;
    waste: number;
    essential: number;
    investment: number;
  }[];
}

export interface VulnerabilityMatrix {
  grid: number[][];
  maxCount: number;
  totalRelapses: number;
  peakWindow: string;
  topTriggers: { trigger: RelapseTrigger; count: number; pct: number }[];
  timeOfDayBreakdown: { label: TimeOfDay; count: number; pct: number }[];
}

export type PeriodType = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';

export interface PeriodReport {
  period: PeriodType;
  startDate: string;
  endDate: string;
  label: string;
  disciplineIndex: number;
  taskEfficiencyPct: number;
  totalTasks: number;
  doneTasks: number;
  failedTasks: number;
  habitConsistencyPct: number;
  relapseCount: number;
  totalIncome: number;
  totalExpense: number;
  wasteExpense: number;
  dailyLimit: number;
  savingsRatePct: number;
  efficiencyDeltaPct: number | null;
  spendDeltaPct: number | null;
  mainTimeLeak: { label: string; count: number } | null;
  mainMoneyLeak: { category: string; amount: number } | null;
  dailyBars: {
    date: string;
    shortLabel: string;
    taskPct: number;
    habitPct: number;
    expense: number;
    waste: number;
    relapses: number;
    status: DayVerdict;
  }[];
  capitalTrend: { date: string; balance: number }[];
  relapseTrend: { label: string; count: number }[];
  tasksInPeriod: Task[];
}

export type AiProvider = 'gemini' | 'openai' | 'ollama';
export type UiTheme = 'obsidian' | 'oled' | 'amber' | 'arctic' | 'paper';

export interface DailyCheckin {
  id: number;
  date: string; // YYYY-MM-DD
  mood: number; // 1..5
  energy: number; // 1..5
  focus_clarity: string;
  sleep_quality: string;
  factors: string[];
  note: string;
  updated_at: string;
  created_at: string;
}

export interface CharacterIndices {
  stress_resilience: number;
  impulsivity: number;
  willpower: number;
  financial_rationality: number;
  consistency: number;
}

export interface AiAudit {
  id: number;
  period_type: 'WEEK' | 'MONTH' | 'AD_HOC' | 'SCHEDULE';
  period_start: string;
  period_end: string;
  summary: string;
  correlations: string[];
  correction_plan: string[];
  stress_resilience: number;
  impulsivity: number;
  willpower: number;
  financial_rationality: number;
  consistency: number;
  provider: string;
  model: string;
  created_at: string;
}

export interface ScheduledSuggestion {
  title: string;
  start_time: string;
  end_time: string;
  category: string;
  rationale: string;
}

export interface AppSettings {
  daily_spend_limit: number;
  starting_balance: number;
  currency_symbol: string;
  heatmap_start_date: string;
  onboarding_completed: boolean;
  user_name: string;
  user_age: number;
  user_occupation: string;
  wake_time: string;
  sleep_time: string;
  ai_provider: AiProvider;
  ai_api_key: string;
  ai_base_url: string;
  ai_model: string;
  strict_mode: boolean;
  notifications_enabled: boolean;
  minimize_to_tray: boolean;
  day_start_hour: number;
  day_end_hour: number;
  ui_theme: UiTheme;
  ui_compact: boolean;
  auto_apply_weekly_template: boolean;
  sync_device_id: string;
  sync_role: 'PC' | 'ANDROID';
  sync_tg_bot_token: string;
  sync_tg_pc_channel_id: string;
  sync_tg_android_channel_id: string;
  sync_secret_key: string;
  sync_auto_enabled: boolean;
  sync_last_at: string;
  sync_last_status: string;
  sync_last_remote_file_id: string;
  settings_updated_at: string;
}

export interface SyncRunResult {
  ok: boolean;
  status: string;
  syncedAt: string;
  pulledCount: number;
  pushed: boolean;
  error?: string;
}

export interface TelegramChannelInfo {
  id: string;
  title: string;
  roleGuess?: 'PC' | 'ANDROID';
}

export type WorkloadMode = 'DAY' | 'WEEK' | 'MONTH';

export interface WorkloadDayItem {
  date: string;
  shortLabel: string;
  dowLabel: string;
  plannedHours: number;
  doneHours: number;
  failedHours: number;
  pendingHours: number;
  freeHours: number;
  tasksCount: number;
  efficiencyPct: number;
  tasks: Task[];
}

export interface ScheduleWorkload {
  mode: WorkloadMode;
  startDate: string;
  endDate: string;
  label: string;
  totalPlannedHours: number;
  totalDoneHours: number;
  totalFailedHours: number;
  totalFreeHours: number;
  avgDailyBusyHours: number;
  peakBusyDay: { date: string; hours: number } | null;
  categoryHours: {
    category: string;
    plannedHours: number;
    doneHours: number;
    pct: number;
  }[];
  days: WorkloadDayItem[];
  hourlyLoad: {
    hour: number;
    label: string;
    occupiedCount: number;
    doneRatePct: number;
  }[];
}

export interface BehavioralFactsSnapshot {
  generatedAt: string;
  today: string;
  stats30d: {
    totalTasks: number;
    doneTasks: number;
    failedTasks: number;
    taskRatePct: number;
    morningSlotFailRatePct: number;
    relapseCount: number;
    relapseRateWhenMorningFailedPct: number;
    relapseRateWhenMorningDonePct: number;
    wasteSpendOnFailedMorningAvg: number;
    wasteSpendOnCleanMorningAvg: number;
    totalSpend: number;
    totalWaste: number;
    totalIncome: number;
    dailyLimit: number;
    overLimitDays: number;
    topTrigger: string;
    peakRelapseHourRange: string;
    mostFailedCategory: string;
    mostFailedSlotHour: string;
  };
  recentFailedTasks: { date: string; start_time: string; title: string; category: string }[];
  recentRelapses: { date: string; time_of_day: string; trigger: string; habit_name: string }[];
  recentWasteTransactions: { date: string; amount: number; category: string; description: string }[];
  habitStates: { name: string; type: HabitType; streakOrCleanDays: number; rate30d: number }[];
  wellnessStats30d?: {
    checkinsCount: number;
    avgMood: number;
    avgEnergy: number;
    latestCheckin: DailyCheckin | null;
  };
}

export interface MonolithApi {
  getHeatmapYears: (years?: number[]) => Promise<YearHeatmapData[]>;
  getRollingHeatmap: (startDate: string) => Promise<RollingHeatmapData>;
  getMonthlyTaskMatrix: (month: string) => Promise<MonthlyTaskMatrix>;

  getTasksByDate: (date: string) => Promise<Task[]>;
  getScheduleWorkload: (mode: WorkloadMode, anchorDate: string) => Promise<ScheduleWorkload>;
  createTask: (input: {
    title: string;
    date: string;
    start_time: string;
    end_time: string;
    category: string;
    notes?: string;
    strict_locked?: boolean;
  }) => Promise<Task>;
  updateTask: (
    id: number,
    patch: Partial<{
      title: string;
      start_time: string;
      end_time: string;
      status: TaskStatus;
      category: string;
      notes: string;
    }>
  ) => Promise<Task>;
  deleteTask: (id: number) => Promise<void>;
  clearTasksByDate: (date: string) => Promise<{ deletedCount: number }>;
  tickStrictMode: () => Promise<{ changed: boolean }>;

  getHabits: (date?: string) => Promise<Habit[]>;
  createHabit: (input: {
    name: string;
    type: HabitType;
    counter_action?: string;
  }) => Promise<Habit>;
  createHabitsBatch: (
    items: Array<{ name: string; type: HabitType; counter_action?: string }>
  ) => Promise<Habit[]>;
  updateHabit: (
    habitId: number,
    patch: Partial<{ name: string; counter_action: string }>
  ) => Promise<Habit>;
  togglePositiveHabit: (habitId: number, date: string) => Promise<void>;
  logUrgeDefeat: (habitId: number, note?: string) => Promise<void>;
  logRelapse: (input: {
    habit_id: number;
    trigger: RelapseTrigger;
    time_of_day: TimeOfDay;
    used_counter_action?: boolean;
  }) => Promise<Relapse>;
  deleteHabit: (habitId: number) => Promise<void>;
  getRelapses: (limit?: number) => Promise<Relapse[]>;
  getVulnerabilityMatrix: () => Promise<VulnerabilityMatrix>;

  getFinanceSummary: (rangeDays?: number) => Promise<FinanceSummary>;
  getTransactions: (filters?: {
    limit?: number;
    type?: TransactionType | 'ALL';
    necessity?: NecessityTag | 'ALL';
    search?: string;
  }) => Promise<Transaction[]>;
  createTransaction: (input: {
    date: string;
    type: TransactionType;
    amount: number;
    category: string;
    necessity: NecessityTag;
    description: string;
  }) => Promise<Transaction>;
  deleteTransaction: (id: number) => Promise<void>;

  getSavingsAndDreams: () => Promise<SavingsAndDreamsSummary>;
  createSavingsOperation: (input: {
    date: string;
    type: 'DEPOSIT' | 'WITHDRAW';
    amount: number;
    purpose: string;
    dream_id?: number | null;
    deduct_from_balance?: boolean;
  }) => Promise<SavingsOperation>;
  deleteSavingsOperation: (id: number) => Promise<void>;
  createDream: (input: {
    title: string;
    target_amount: number;
    deadline?: string;
    motivation_note?: string;
    is_primary?: boolean;
  }) => Promise<Dream>;
  updateDream: (
    id: number,
    patch: Partial<{
      title: string;
      target_amount: number;
      deadline: string;
      motivation_note: string;
      is_primary: boolean;
    }>
  ) => Promise<Dream>;
  setPrimaryDream: (id: number) => Promise<void>;
  fulfillDream: (id: number) => Promise<void>;
  deleteDream: (id: number) => Promise<void>;
  generateDreamMotivation: (dreamId?: number) => Promise<{ message: string; provider: string }>;

  getPeriodReport: (period: PeriodType, anchorDate: string) => Promise<PeriodReport>;

  getSettings: () => Promise<AppSettings>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  testAiConnection: (override?: Partial<AppSettings>) => Promise<{ ok: boolean; message: string; models?: string[] }>;
  resetDemoData: () => Promise<void>;
  resetCleanProfile: () => Promise<void>;
  exportDatabaseJson: () => Promise<{ path: string }>;

  getAiAudits: () => Promise<AiAudit[]>;
  getBehavioralSnapshot: () => Promise<BehavioralFactsSnapshot>;
  runAiAudit: (periodType: 'WEEK' | 'MONTH' | 'AD_HOC') => Promise<AiAudit>;
  askAiAnalyst: (question: string) => Promise<{ answer: string; provider: string; model: string }>;
  aiAutoSchedule: (input: { date: string; rawGoals: string }) => Promise<{
    suggestions: ScheduledSuggestion[];
    rationale: string;
    provider: string;
  }>;
  applySuggestedSchedule: (date: string, items: ScheduledSuggestion[]) => Promise<Task[]>;

  toggleFullscreenLockIn: (locked: boolean) => Promise<void>;
  onStateChanged: (callback: () => void) => () => void;
  onQuickLockInTrigger: (callback: () => void) => () => void;

  getCheckinByDate: (date: string) => Promise<DailyCheckin | null>;
  getRecentCheckins: (days?: number) => Promise<DailyCheckin[]>;
  upsertDailyCheckin: (input: {
    date: string;
    mood: number;
    energy: number;
    focus_clarity: string;
    sleep_quality: string;
    factors: string[];
    note?: string;
  }) => Promise<DailyCheckin>;

  getWeeklyTemplate: () => Promise<WeeklyTemplateSlot[]>;
  createWeeklyTemplateSlots: (input: {
    days_of_week: number[];
    title: string;
    start_time: string;
    end_time: string;
    category: string;
    notes?: string;
    strict_locked?: boolean;
  }) => Promise<WeeklyTemplateSlot[]>;
  updateWeeklyTemplateSlot: (
    id: number,
    patch: Partial<{
      day_of_week: number;
      title: string;
      start_time: string;
      end_time: string;
      category: string;
      notes: string;
      active: boolean;
      strict_locked: boolean;
    }>
  ) => Promise<WeeklyTemplateSlot>;
  deleteWeeklyTemplateSlot: (id: number) => Promise<void>;
  duplicateWeeklyTemplateDay: (
    sourceDay: number,
    targetDays: number[],
    overwrite?: boolean
  ) => Promise<WeeklyTemplateSlot[]>;
  importWeekToTemplate: (
    anchorDate: string,
    overwrite?: boolean
  ) => Promise<WeeklyTemplateSlot[]>;
  applyWeeklyTemplateToRange: (
    startDate: string,
    daysCount?: number,
    overwriteExisting?: boolean
  ) => Promise<{ createdCount: number }>;
  duplicateScheduleWeek: (
    sourceAnchorDate: string,
    targetAnchorDate: string,
    overwrite?: boolean
  ) => Promise<{ createdCount: number }>;
  duplicateScheduleDay: (
    sourceDate: string,
    targetDate: string,
    overwrite?: boolean
  ) => Promise<{ createdCount: number }>;

  syncDiscoverChannels: (botToken: string) => Promise<{
    ok: boolean;
    botUsername?: string;
    channels: TelegramChannelInfo[];
    error?: string;
  }>;
  syncGenerateKey: () => Promise<string>;
  syncGetPairingPayload: () => Promise<{ payload: string; qrDataUrl: string }>;
  syncImportPairingPayload: (rawPayload: string) => Promise<AppSettings>;
  syncNow: (reason?: 'MANUAL' | 'AUTO' | 'STARTUP') => Promise<SyncRunResult>;
}
