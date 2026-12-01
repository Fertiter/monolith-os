export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'ACTIVE', 'DONE', 'FAILED')),
  strict_locked INTEGER NOT NULL DEFAULT 1,
  category TEXT NOT NULL DEFAULT 'DEEP_WORK',
  notes TEXT NOT NULL DEFAULT '',
  completed_at TEXT,
  template_sync_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date, start_time);

CREATE TABLE IF NOT EXISTS weekly_template_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
  title TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'DEEP_WORK',
  notes TEXT NOT NULL DEFAULT '',
  strict_locked INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_weekly_tpl_dow ON weekly_template_slots(day_of_week, start_time);

CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('POSITIVE', 'NEGATIVE')),
  target_frequency TEXT NOT NULL DEFAULT 'DAILY',
  counter_action TEXT NOT NULL DEFAULT '',
  clean_since TEXT,
  best_clean_seconds INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  logged_at TEXT NOT NULL,
  UNIQUE(habit_id, date)
);

CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(date, habit_id);

CREATE TABLE IF NOT EXISTS relapses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  occurred_at TEXT NOT NULL,
  date TEXT NOT NULL,
  hour_of_day INTEGER NOT NULL,
  day_of_week INTEGER NOT NULL,
  time_of_day TEXT NOT NULL CHECK(time_of_day IN ('Утро', 'День', 'Вечер', 'Ночь')),
  trigger TEXT NOT NULL CHECK(trigger IN ('Стресс', 'Усталость', 'Скука', 'Окружение', 'Позднее время')),
  counter_action_used TEXT NOT NULL DEFAULT '',
  previous_clean_seconds INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_relapses_date ON relapses(date, habit_id);

CREATE TABLE IF NOT EXISTS urge_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  occurred_at TEXT NOT NULL,
  date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_urge_logs_habit ON urge_logs(habit_id, date);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  date TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('INCOME', 'EXPENSE')),
  amount REAL NOT NULL,
  category TEXT NOT NULL,
  necessity TEXT NOT NULL CHECK(necessity IN ('ESSENTIAL', 'WASTE', 'INVESTMENT', 'INCOME')),
  description TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date, type);

CREATE TABLE IF NOT EXISTS dreams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  title TEXT NOT NULL,
  target_amount REAL NOT NULL,
  deadline TEXT NOT NULL DEFAULT '',
  motivation_note TEXT NOT NULL DEFAULT '',
  is_primary INTEGER NOT NULL DEFAULT 0,
  achieved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS savings_operations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  date TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('DEPOSIT', 'WITHDRAW')),
  amount REAL NOT NULL,
  purpose TEXT NOT NULL,
  dream_id INTEGER REFERENCES dreams(id) ON DELETE SET NULL,
  affects_balance INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_savings_ops_date ON savings_operations(date DESC, id DESC);

CREATE TABLE IF NOT EXISTS ai_audits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  period_type TEXT NOT NULL CHECK(period_type IN ('WEEK', 'MONTH', 'AD_HOC', 'SCHEDULE')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  summary TEXT NOT NULL,
  correlations_json TEXT NOT NULL,
  correction_plan_json TEXT NOT NULL,
  stress_resilience INTEGER NOT NULL,
  impulsivity INTEGER NOT NULL,
  willpower INTEGER NOT NULL,
  financial_rationality INTEGER NOT NULL,
  consistency INTEGER NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_audits_created ON ai_audits(created_at DESC);

CREATE TABLE IF NOT EXISTS daily_checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT,
  updated_at TEXT,
  deleted_at TEXT,
  date TEXT NOT NULL UNIQUE,
  mood INTEGER NOT NULL DEFAULT 3 CHECK(mood BETWEEN 1 AND 5),
  energy INTEGER NOT NULL DEFAULT 3 CHECK(energy BETWEEN 1 AND 5),
  focus_clarity TEXT NOT NULL DEFAULT 'Норма',
  sleep_quality TEXT NOT NULL DEFAULT 'Норма',
  factors_json TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_daily_checkins_date ON daily_checkins(date DESC);
`;
