import type {
  AiAudit,
  AppSettings,
  DailyCheckin,
  Dream,
  Habit,
  HabitType,
  NecessityTag,
  Relapse,
  RelapseTrigger,
  SavingsOperation,
  ScheduledSuggestion,
  Task,
  TaskStatus,
  TimeOfDay,
  Transaction,
  TransactionType,
  UiTheme,
} from '../types';
import { DEFAULT_SETTINGS, type SqliteDatabase } from './seed';
import { SYNCABLE_SETTING_KEYS, newSyncId } from './syncSchema';
import { fmtDate, getNumericSetting, getSettingValue } from '../services/analytics';
import { sendWindowsToast } from '../services/notifications';

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return fmtDate(dt);
}

function parseMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getTasksByDate(db: SqliteDatabase, date: string): Task[] {
  return db
    .prepare('SELECT * FROM tasks WHERE date = ? AND deleted_at IS NULL ORDER BY start_time ASC')
    .all(date) as Task[];
}

export function createTask(
  db: SqliteDatabase,
  input: {
    title: string;
    date: string;
    start_time: string;
    end_time: string;
    category: string;
    notes?: string;
    strict_locked?: boolean;
  }
): Task {
  if (!input.title || !input.title.trim()) {
    throw new Error('Укажите название слота.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) {
    throw new Error('Некорректный формат даты (ожидается YYYY-MM-DD).');
  }
  if (!/^\d{2}:\d{2}$/.test(input.start_time || '') || !/^\d{2}:\d{2}$/.test(input.end_time || '')) {
    throw new Error('Некорректный формат времени (ожидается HH:MM).');
  }
  if (parseMin(input.end_time) <= parseMin(input.start_time)) {
    throw new Error('Время окончания должно быть позже времени начала.');
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const todayStr = fmtDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const strictGlobal = getSettingValue(db, 'strict_mode', 'true') === 'true';
  const strict =
    strictGlobal && (input.strict_locked !== undefined ? input.strict_locked : true);

  let initialStatus: TaskStatus = 'PENDING';
  if (input.date < todayStr) {
    initialStatus = strict ? 'FAILED' : 'PENDING';
  } else if (input.date === todayStr) {
    const startM = parseMin(input.start_time);
    const endM = parseMin(input.end_time);
    if (nowMin >= endM) {
      initialStatus = strict ? 'FAILED' : 'PENDING';
    } else if (nowMin >= startM && nowMin < endM) {
      initialStatus = 'ACTIVE';
    }
  }

  const syncId = newSyncId();
  const res = db
    .prepare(
      `INSERT INTO tasks (sync_id, updated_at, deleted_at, title, date, start_time, end_time, status, strict_locked, category, notes, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      syncId,
      nowIso,
      input.title.trim(),
      input.date,
      input.start_time,
      input.end_time,
      initialStatus,
      strict ? 1 : 0,
      input.category || 'DEEP_WORK',
      input.notes || '',
      nowIso
    );

  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(res.lastInsertRowid) as Task;
}

export function updateTask(
  db: SqliteDatabase,
  id: number,
  patch: Partial<{
    title: string;
    start_time: string;
    end_time: string;
    status: TaskStatus;
    category: string;
    notes: string;
  }>
): Task {
  const existing = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL')
    .get(id) as Task | undefined;
  if (!existing) throw new Error('Задача не найдена.');

  const strictGlobal = getSettingValue(db, 'strict_mode', 'true') === 'true';
  if (existing.status === 'FAILED' && strictGlobal && existing.strict_locked === 1) {
    throw new Error(
      'STRICT MODE: Слот со статусом FAILED заблокирован. Редактирование задним числом запрещено.'
    );
  }

  const nextTitle = patch.title !== undefined ? patch.title.trim() : existing.title;
  if (!nextTitle) throw new Error('Название слота не может быть пустым.');
  const nextStart = patch.start_time ?? existing.start_time;
  const nextEnd = patch.end_time ?? existing.end_time;
  if (!/^\d{2}:\d{2}$/.test(nextStart) || !/^\d{2}:\d{2}$/.test(nextEnd)) {
    throw new Error('Некорректный формат времени (ожидается HH:MM).');
  }
  if (parseMin(nextEnd) <= parseMin(nextStart)) {
    throw new Error('Время окончания должно быть позже времени начала.');
  }

  const nowIso = new Date().toISOString();
  const nextStatus = patch.status ?? existing.status;
  const completedAt =
    nextStatus === 'DONE'
      ? existing.status !== 'DONE'
        ? nowIso
        : existing.completed_at
      : null;

  db.prepare(
    `UPDATE tasks
     SET title = ?, start_time = ?, end_time = ?, status = ?, category = ?, notes = ?, completed_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextTitle,
    nextStart,
    nextEnd,
    nextStatus,
    patch.category ?? existing.category,
    patch.notes ?? existing.notes,
    completedAt,
    nowIso,
    id
  );

  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Task;
}

export function deleteTask(db: SqliteDatabase, id: number): void {
  const existing = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL')
    .get(id) as Task | undefined;
  if (!existing) return;
  const strictGlobal = getSettingValue(db, 'strict_mode', 'true') === 'true';
  if (existing.status === 'FAILED' && (existing.strict_locked === 1 || strictGlobal)) {
    throw new Error('STRICT MODE: Нельзя удалить проваленный (FAILED) слот.');
  }
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE id = ?').run(nowIso, nowIso, id);
}

export function getHabits(db: SqliteDatabase, targetDate?: string): Habit[] {
  const todayStr = targetDate || fmtDate(new Date());
  const rows = db
    .prepare('SELECT * FROM habits WHERE active = 1 AND deleted_at IS NULL ORDER BY type ASC, id ASC')
    .all() as Habit[];

  const start30 = addDays(todayStr, -29);

  return rows.map((h) => {
    if (h.type === 'POSITIVE') {
      const allDoneRows = db
        .prepare(
          'SELECT date FROM habit_logs WHERE habit_id = ? AND completed = 1 AND deleted_at IS NULL ORDER BY date ASC'
        )
        .all(h.id) as Array<{ date: string }>;
      const doneSet = new Set(allDoneRows.map((l) => l.date));
      const completed_today = doneSet.has(todayStr);

      let streak = 0;
      let cursor = completed_today ? todayStr : addDays(todayStr, -1);
      while (doneSet.has(cursor)) {
        streak++;
        cursor = addDays(cursor, -1);
      }

      let bestStreak = 0;
      let running = 0;
      let prevDate = '';
      for (const r of allDoneRows) {
        if (prevDate && addDays(prevDate, 1) === r.date) {
          running++;
        } else {
          running = 1;
        }
        if (running > bestStreak) bestStreak = running;
        prevDate = r.date;
      }

      let done30 = 0;
      const recent_days: { date: string; completed: boolean }[] = [];
      for (let i = 0; i < 30; i++) {
        const dt = addDays(start30, i);
        const done = doneSet.has(dt);
        if (done) done30++;
        recent_days.push({ date: dt, completed: done });
      }

      return {
        ...h,
        completed_today,
        streak_days: streak,
        best_streak_days: bestStreak,
        total_done_count: allDoneRows.length,
        month_rate: Math.round((done30 / 30) * 100),
        recent_days,
      };
    }

    const rel30 = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM relapses WHERE habit_id = ? AND date >= ? AND deleted_at IS NULL')
        .get(h.id, start30) as { cnt: number }
    ).cnt;
    const relTotal = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM relapses WHERE habit_id = ? AND deleted_at IS NULL')
        .get(h.id) as { cnt: number }
    ).cnt;
    const urgeDefeats = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM urge_logs WHERE habit_id = ? AND deleted_at IS NULL')
        .get(h.id) as { cnt: number }
    ).cnt;

    return {
      ...h,
      relapse_count_30d: rel30,
      relapse_count_total: relTotal,
      urge_defeats_count: urgeDefeats,
    };
  });
}

export function updateHabit(
  db: SqliteDatabase,
  habitId: number,
  patch: Partial<{ name: string; counter_action: string }>
): Habit {
  const existing = db
    .prepare('SELECT * FROM habits WHERE id = ? AND deleted_at IS NULL')
    .get(habitId) as Habit | undefined;
  if (!existing) throw new Error('Привычка не найдена');
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE habits SET name = ?, counter_action = ?, updated_at = ? WHERE id = ?').run(
    patch.name !== undefined ? patch.name.trim() || existing.name : existing.name,
    patch.counter_action !== undefined ? patch.counter_action.trim() : existing.counter_action,
    nowIso,
    habitId
  );
  return db.prepare('SELECT * FROM habits WHERE id = ?').get(habitId) as Habit;
}

export function logUrgeDefeat(db: SqliteDatabase, habitId: number, note?: string): void {
  const now = new Date();
  const nowIso = now.toISOString();
  db.prepare(
    'INSERT INTO urge_logs (sync_id, updated_at, deleted_at, habit_id, occurred_at, date, note) VALUES (?, ?, NULL, ?, ?, ?, ?)'
  ).run(newSyncId(), nowIso, habitId, nowIso, fmtDate(now), note || '');
}

export function createHabit(
  db: SqliteDatabase,
  input: { name: string; type: HabitType; counter_action?: string }
): Habit {
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO habits (sync_id, updated_at, deleted_at, name, type, target_frequency, counter_action, clean_since, best_clean_seconds, active, created_at)
       VALUES (?, ?, NULL, ?, ?, 'DAILY', ?, ?, 0, 1, ?)`
    )
    .run(
      newSyncId(),
      nowIso,
      input.name.trim(),
      input.type,
      input.counter_action?.trim() || '',
      input.type === 'NEGATIVE' ? nowIso : null,
      nowIso
    );
  return db.prepare('SELECT * FROM habits WHERE id = ?').get(res.lastInsertRowid) as Habit;
}

export function createHabitsBatch(
  db: SqliteDatabase,
  items: Array<{ name: string; type: HabitType; counter_action?: string }>
): Habit[] {
  const created: Habit[] = [];
  const nowIso = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO habits (sync_id, updated_at, deleted_at, name, type, target_frequency, counter_action, clean_since, best_clean_seconds, active, created_at)
     VALUES (?, ?, NULL, ?, ?, 'DAILY', ?, ?, 0, 1, ?)`
  );
  const existingRows = db
    .prepare('SELECT LOWER(TRIM(name)) as nm, type FROM habits WHERE active = 1 AND deleted_at IS NULL')
    .all() as Array<{ nm: string; type: HabitType }>;
  const existingKeys = new Set(existingRows.map((r) => `${r.type}:${r.nm}`));

  db.exec('BEGIN TRANSACTION');
  try {
    for (const item of items) {
      const trimmed = item.name.trim();
      if (!trimmed) continue;
      const key = `${item.type}:${trimmed.toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      const res = insert.run(
        newSyncId(),
        nowIso,
        trimmed,
        item.type,
        item.type === 'NEGATIVE' ? item.counter_action?.trim() || '' : '',
        item.type === 'NEGATIVE' ? nowIso : null,
        nowIso
      );
      created.push(db.prepare('SELECT * FROM habits WHERE id = ?').get(res.lastInsertRowid) as Habit);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return created;
}

export function togglePositiveHabit(
  db: SqliteDatabase,
  habitId: number,
  date: string
): void {
  const existing = db
    .prepare('SELECT id, completed FROM habit_logs WHERE habit_id = ? AND date = ?')
    .get(habitId, date) as { id: number; completed: number } | undefined;

  const nowIso = new Date().toISOString();
  if (existing) {
    db.prepare(
      'UPDATE habit_logs SET completed = ?, logged_at = ?, updated_at = ?, deleted_at = NULL WHERE id = ?'
    ).run(existing.completed === 1 ? 0 : 1, nowIso, nowIso, existing.id);
  } else {
    const habitRow = db.prepare('SELECT sync_id FROM habits WHERE id = ?').get(habitId) as
      | { sync_id: string }
      | undefined;
    const logSyncId = `${habitRow?.sync_id || habitId}::${date}`;
    db.prepare(
      'INSERT INTO habit_logs (sync_id, updated_at, deleted_at, habit_id, date, completed, logged_at) VALUES (?, ?, NULL, ?, ?, 1, ?)'
    ).run(logSyncId, nowIso, habitId, date, nowIso);
  }
}

export function logRelapse(
  db: SqliteDatabase,
  input: {
    habit_id: number;
    trigger: RelapseTrigger;
    time_of_day: TimeOfDay;
    used_counter_action?: boolean;
  }
): Relapse {
  const habit = db
    .prepare('SELECT * FROM habits WHERE id = ? AND deleted_at IS NULL')
    .get(input.habit_id) as Habit | undefined;
  if (!habit) throw new Error('Привычка не найдена');

  const now = new Date();
  const nowIso = now.toISOString();
  const dateStr = fmtDate(now);
  const hour = now.getHours();
  const monDow = (now.getDay() + 6) % 7;

  const prevCleanSec = habit.clean_since
    ? Math.max(0, Math.floor((now.getTime() - new Date(habit.clean_since).getTime()) / 1000))
    : 0;
  const bestClean = Math.max(habit.best_clean_seconds || 0, prevCleanSec);

  const res = db
    .prepare(
      `INSERT INTO relapses (
        sync_id, updated_at, deleted_at, habit_id, occurred_at, date, hour_of_day, day_of_week, time_of_day,
        trigger, counter_action_used, previous_clean_seconds
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      newSyncId(),
      nowIso,
      input.habit_id,
      nowIso,
      dateStr,
      hour,
      monDow,
      input.time_of_day,
      input.trigger,
      input.used_counter_action ? habit.counter_action : '',
      prevCleanSec
    );

  db.prepare(
    'UPDATE habits SET clean_since = ?, best_clean_seconds = ?, updated_at = ? WHERE id = ?'
  ).run(nowIso, bestClean, nowIso, input.habit_id);

  return db.prepare('SELECT * FROM relapses WHERE id = ?').get(res.lastInsertRowid) as Relapse;
}

export function deleteHabit(db: SqliteDatabase, habitId: number): void {
  const nowIso = new Date().toISOString();
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare('UPDATE habits SET active = 0, deleted_at = ?, updated_at = ? WHERE id = ?').run(
      nowIso,
      nowIso,
      habitId
    );
    db.prepare(
      'UPDATE relapses SET deleted_at = ?, updated_at = ? WHERE habit_id = ? AND deleted_at IS NULL'
    ).run(nowIso, nowIso, habitId);
    db.prepare(
      'UPDATE urge_logs SET deleted_at = ?, updated_at = ? WHERE habit_id = ? AND deleted_at IS NULL'
    ).run(nowIso, nowIso, habitId);
    db.prepare(
      'UPDATE habit_logs SET deleted_at = ?, updated_at = ? WHERE habit_id = ? AND deleted_at IS NULL'
    ).run(nowIso, nowIso, habitId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getRelapses(db: SqliteDatabase, limit = 50): Relapse[] {
  return db
    .prepare(
      `SELECT r.*, h.name as habit_name
       FROM relapses r
       JOIN habits h ON h.id = r.habit_id
       WHERE r.deleted_at IS NULL AND h.deleted_at IS NULL
       ORDER BY r.occurred_at DESC
       LIMIT ?`
    )
    .all(limit) as Relapse[];
}

export function getTransactions(
  db: SqliteDatabase,
  filters?: {
    limit?: number;
    type?: TransactionType | 'ALL';
    necessity?: NecessityTag | 'ALL';
    search?: string;
  }
): Transaction[] {
  const limit = filters?.limit || 200;
  const clauses: string[] = ['deleted_at IS NULL'];
  const params: any[] = [];

  if (filters?.type && filters.type !== 'ALL') {
    clauses.push('type = ?');
    params.push(filters.type);
  }
  if (filters?.necessity && filters.necessity !== 'ALL') {
    clauses.push('necessity = ?');
    params.push(filters.necessity);
  }
  if (filters?.search?.trim()) {
    clauses.push('(category LIKE ? OR description LIKE ? OR date LIKE ?)');
    const q = `%${filters.search.trim()}%`;
    params.push(q, q, q);
  }

  const where = `WHERE ${clauses.join(' AND ')}`;
  params.push(limit);

  return db
    .prepare(`SELECT * FROM transactions ${where} ORDER BY date DESC, id DESC LIMIT ?`)
    .all(...params) as Transaction[];
}

export function createTransaction(
  db: SqliteDatabase,
  input: {
    date: string;
    type: TransactionType;
    amount: number;
    category: string;
    necessity: NecessityTag;
    description: string;
  }
): Transaction {
  const amt = Number(input.amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Сумма операции должна быть больше 0.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) {
    throw new Error('Некорректная дата операции.');
  }
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO transactions (sync_id, updated_at, deleted_at, date, timestamp, type, amount, category, necessity, description)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      newSyncId(),
      nowIso,
      input.date,
      nowIso,
      input.type,
      Math.round(amt * 100) / 100,
      input.category?.trim() || 'Прочее',
      input.necessity,
      input.description || ''
    );

  const todayStr = fmtDate(new Date());
  if (input.type === 'EXPENSE' && input.necessity !== 'INVESTMENT' && input.date === todayStr) {
    const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);
    const currency = getSettingValue(db, 'currency_symbol', 'BYN');
    const notificationsEnabled = getSettingValue(db, 'notifications_enabled', 'true') === 'true';
    const spendRow = db
      .prepare(
        "SELECT SUM(amount) as exp FROM transactions WHERE date = ? AND type = 'EXPENSE' AND necessity != 'INVESTMENT' AND deleted_at IS NULL"
      )
      .get(todayStr) as { exp: number | null };
    const totalToday = Math.round((spendRow.exp || 0) * 100) / 100;
    if (totalToday > dailyLimit) {
      sendWindowsToast(
        `budget-over-${todayStr}`,
        'ДНЕВНОЙ ЛИМИТ ПРЕВЫШЕН',
        `Расход ${totalToday} ${currency} превышает лимит ${dailyLimit} ${currency}`,
        notificationsEnabled
      );
    }
  }

  return db
    .prepare('SELECT * FROM transactions WHERE id = ?')
    .get(res.lastInsertRowid) as Transaction;
}

export function deleteTransaction(db: SqliteDatabase, id: number): void {
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE transactions SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
    nowIso,
    nowIso,
    id
  );
}

export function getSettings(db: SqliteDatabase): AppSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map<string, string>(Object.entries(DEFAULT_SETTINGS));
  for (const r of rows) map.set(r.key, r.value);

  const parseNum = (val: string | undefined, fallback: number) => {
    if (val === undefined || val === '') return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  return {
    daily_spend_limit: parseNum(map.get('daily_spend_limit'), 85),
    starting_balance: parseNum(map.get('starting_balance'), 0),
    currency_symbol: map.get('currency_symbol') || 'BYN',
    heatmap_start_date: map.get('heatmap_start_date') || `${new Date().getFullYear()}-01-01`,
    onboarding_completed: map.get('onboarding_completed') === 'true',
    user_name: map.get('user_name') || '',
    user_age: parseNum(map.get('user_age'), 25),
    user_occupation: map.get('user_occupation') || '',
    wake_time: map.get('wake_time') || '06:30',
    sleep_time: map.get('sleep_time') || '23:30',
    ai_provider: (map.get('ai_provider') as AppSettings['ai_provider']) || 'gemini',
    ai_api_key: map.get('ai_api_key') || '',
    ai_base_url: map.get('ai_base_url') || 'https://api.openai.com/v1',
    ai_model: map.get('ai_model') || 'gemini-4-hydrogen',
    strict_mode: map.get('strict_mode') !== 'false',
    notifications_enabled: map.get('notifications_enabled') !== 'false',
    minimize_to_tray: map.get('minimize_to_tray') !== 'false',
    day_start_hour: parseNum(map.get('day_start_hour'), 5),
    day_end_hour: parseNum(map.get('day_end_hour'), 23),
    ui_theme: (
      ['obsidian', 'oled', 'amber', 'arctic', 'paper'].includes(String(map.get('ui_theme')))
        ? map.get('ui_theme')
        : 'obsidian'
    ) as UiTheme,
    ui_compact: map.get('ui_compact') === 'true',
    sync_device_id: map.get('sync_device_id') || '',
    sync_role: map.get('sync_role') === 'ANDROID' ? 'ANDROID' : 'PC',
    sync_tg_bot_token: map.get('sync_tg_bot_token') || '',
    sync_tg_pc_channel_id: map.get('sync_tg_pc_channel_id') || '',
    sync_tg_android_channel_id: map.get('sync_tg_android_channel_id') || '',
    sync_secret_key: map.get('sync_secret_key') || '',
    sync_auto_enabled: map.get('sync_auto_enabled') !== 'false',
    sync_last_at: map.get('sync_last_at') || '',
    sync_last_status: map.get('sync_last_status') || '',
    sync_last_remote_file_id: map.get('sync_last_remote_file_id') || '',
    settings_updated_at: map.get('settings_updated_at') || '',
  };
}

const SYNCABLE_KEY_SET = new Set<string>(SYNCABLE_SETTING_KEYS);

export function updateSettings(
  db: SqliteDatabase,
  patch: Partial<AppSettings>
): AppSettings {
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  let touchedSyncable = false;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (SYNCABLE_KEY_SET.has(k)) touchedSyncable = true;
    upsert.run(k, String(v));
  }
  if (touchedSyncable) {
    upsert.run('settings_updated_at', new Date().toISOString());
  }
  return getSettings(db);
}

export function getAiAudits(db: SqliteDatabase): AiAudit[] {
  const rows = db
    .prepare('SELECT * FROM ai_audits WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 30')
    .all() as Array<any>;

  return rows.map((r) => ({
    id: r.id,
    period_type: r.period_type,
    period_start: r.period_start,
    period_end: r.period_end,
    summary: r.summary,
    correlations: JSON.parse(r.correlations_json || '[]'),
    correction_plan: JSON.parse(r.correction_plan_json || '[]'),
    stress_resilience: r.stress_resilience,
    impulsivity: r.impulsivity,
    willpower: r.willpower,
    financial_rationality: r.financial_rationality,
    consistency: r.consistency,
    provider: r.provider,
    model: r.model,
    created_at: r.created_at,
  }));
}

export function applySuggestedSchedule(
  db: SqliteDatabase,
  date: string,
  items: ScheduledSuggestion[]
): Task[] {
  const created: Task[] = [];
  for (const item of items) {
    created.push(
      createTask(db, {
        title: item.title,
        date,
        start_time: item.start_time,
        end_time: item.end_time,
        category: item.category || 'DEEP_WORK',
        notes: item.rationale || '',
      })
    );
  }
  return created;
}

export function buildDatabaseExportPayload(db: SqliteDatabase) {
  return {
    exportedAt: new Date().toISOString(),
    settings: getSettings(db),
    tasks: db.prepare('SELECT * FROM tasks WHERE deleted_at IS NULL').all(),
    habits: db.prepare('SELECT * FROM habits WHERE deleted_at IS NULL').all(),
    habit_logs: db.prepare('SELECT * FROM habit_logs WHERE deleted_at IS NULL').all(),
    relapses: db.prepare('SELECT * FROM relapses WHERE deleted_at IS NULL').all(),
    urge_logs: db.prepare('SELECT * FROM urge_logs WHERE deleted_at IS NULL').all(),
    transactions: db.prepare('SELECT * FROM transactions WHERE deleted_at IS NULL').all(),
    dreams: db.prepare('SELECT * FROM dreams WHERE deleted_at IS NULL').all(),
    savings_operations: db
      .prepare('SELECT * FROM savings_operations WHERE deleted_at IS NULL')
      .all(),
    daily_checkins: db.prepare('SELECT * FROM daily_checkins WHERE deleted_at IS NULL').all(),
    ai_audits: db.prepare('SELECT * FROM ai_audits WHERE deleted_at IS NULL').all(),
  };
}

export function createSavingsOperation(
  db: SqliteDatabase,
  input: {
    date: string;
    type: 'DEPOSIT' | 'WITHDRAW';
    amount: number;
    purpose: string;
    dream_id?: number | null;
    deduct_from_balance?: boolean;
  }
): SavingsOperation {
  const amt = Number(input.amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Сумма операции должна быть больше 0.');
  }

  const nowIso = new Date().toISOString();
  const affects = input.deduct_from_balance ? 1 : 0;

  db.exec('BEGIN TRANSACTION');
  try {
    if (input.type === 'DEPOSIT' && input.deduct_from_balance) {
      const startBal = getNumericSetting(db, 'starting_balance', 0);
      const balRow = db
        .prepare(
          `SELECT
             SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END) as inc,
             SUM(CASE WHEN type = 'EXPENSE' THEN amount ELSE 0 END) as exp
           FROM transactions WHERE deleted_at IS NULL`
        )
        .get() as { inc: number | null; exp: number | null };
      const availableBalance =
        Math.round((startBal + (balRow.inc || 0) - (balRow.exp || 0)) * 100) / 100;
      if (amt > availableBalance + 0.001) {
        const currency = getSettingValue(db, 'currency_symbol', 'BYN');
        throw new Error(
          `Недостаточно средств на балансе (${availableBalance} ${currency}). Сначала внесите доход или снимите галочку «Списать с баланса».`
        );
      }

      db.prepare(
        `INSERT INTO transactions (sync_id, updated_at, deleted_at, date, timestamp, type, amount, category, necessity, description)
         VALUES (?, ?, NULL, ?, ?, 'EXPENSE', ?, 'Инвестиции/Обучение', 'INVESTMENT', ?)`
      ).run(newSyncId(), nowIso, input.date, nowIso, amt, `Выделено на мечту: ${input.purpose}`);
    }

    const res = db
      .prepare(
        `INSERT INTO savings_operations (sync_id, updated_at, deleted_at, date, timestamp, type, amount, purpose, dream_id, affects_balance)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        newSyncId(),
        nowIso,
        input.date,
        nowIso,
        input.type,
        amt,
        input.purpose.trim() ||
          (input.type === 'DEPOSIT' ? 'Пополнение резерва' : 'Списание из накоплений'),
        input.dream_id ?? null,
        affects
      );

    db.exec('COMMIT');
    return db
      .prepare('SELECT * FROM savings_operations WHERE id = ?')
      .get(res.lastInsertRowid) as SavingsOperation;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function deleteSavingsOperation(db: SqliteDatabase, id: number): void {
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE savings_operations SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
    nowIso,
    nowIso,
    id
  );
}

export function createDream(
  db: SqliteDatabase,
  input: {
    title: string;
    target_amount: number;
    deadline?: string;
    motivation_note?: string;
    is_primary?: boolean;
  }
): Dream {
  const target = Number(input.target_amount);
  if (!input.title.trim() || !Number.isFinite(target) || target <= 0) {
    throw new Error('Укажите название мечты и корректную целевую сумму.');
  }

  const nowIso = new Date().toISOString();
  const makePrimary = input.is_primary !== false;
  if (makePrimary) {
    db.prepare('UPDATE dreams SET is_primary = 0, updated_at = ? WHERE deleted_at IS NULL').run(
      nowIso
    );
  }

  const res = db
    .prepare(
      `INSERT INTO dreams (sync_id, updated_at, deleted_at, title, target_amount, deadline, motivation_note, is_primary, achieved, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 0, ?)`
    )
    .run(
      newSyncId(),
      nowIso,
      input.title.trim(),
      target,
      input.deadline || '',
      input.motivation_note?.trim() || '',
      makePrimary ? 1 : 0,
      nowIso
    );

  return db.prepare('SELECT * FROM dreams WHERE id = ?').get(res.lastInsertRowid) as Dream;
}

export function updateDream(
  db: SqliteDatabase,
  id: number,
  patch: Partial<{
    title: string;
    target_amount: number;
    deadline: string;
    motivation_note: string;
    is_primary: boolean;
  }>
): Dream {
  const existing = db
    .prepare('SELECT * FROM dreams WHERE id = ? AND deleted_at IS NULL')
    .get(id) as Dream | undefined;
  if (!existing) throw new Error('Мечта не найдена.');

  const nowIso = new Date().toISOString();
  const nextTitle =
    patch.title !== undefined ? patch.title.trim() || existing.title : existing.title;
  const nextTarget =
    patch.target_amount !== undefined &&
    Number.isFinite(Number(patch.target_amount)) &&
    Number(patch.target_amount) > 0
      ? Number(patch.target_amount)
      : existing.target_amount;
  const nextDeadline = patch.deadline !== undefined ? patch.deadline : existing.deadline;
  const nextNote =
    patch.motivation_note !== undefined ? patch.motivation_note.trim() : existing.motivation_note;
  const nextPrimary =
    patch.is_primary !== undefined ? (patch.is_primary ? 1 : 0) : existing.is_primary;

  if (nextPrimary === 1) {
    db.prepare('UPDATE dreams SET is_primary = 0, updated_at = ? WHERE deleted_at IS NULL').run(
      nowIso
    );
  }

  db.prepare(
    `UPDATE dreams
     SET title = ?, target_amount = ?, deadline = ?, motivation_note = ?, is_primary = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextTitle, nextTarget, nextDeadline, nextNote, nextPrimary, nowIso, id);

  return db.prepare('SELECT * FROM dreams WHERE id = ?').get(id) as Dream;
}

export function setPrimaryDream(db: SqliteDatabase, id: number): void {
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE dreams SET is_primary = 0, updated_at = ? WHERE deleted_at IS NULL').run(
    nowIso
  );
  db.prepare('UPDATE dreams SET is_primary = 1, updated_at = ? WHERE id = ?').run(nowIso, id);
}

export function fulfillDream(db: SqliteDatabase, id: number): void {
  const todayStr = fmtDate(new Date());
  const nowIso = new Date().toISOString();

  db.exec('BEGIN TRANSACTION');
  try {
    const dream = db
      .prepare('SELECT * FROM dreams WHERE id = ? AND deleted_at IS NULL')
      .get(id) as Dream | undefined;
    if (!dream) throw new Error('Мечта не найдена.');
    if (dream.achieved === 1) throw new Error('Мечта уже отмечена реализованной.');

    db.prepare(
      `INSERT INTO savings_operations (sync_id, updated_at, deleted_at, date, timestamp, type, amount, purpose, dream_id, affects_balance)
       VALUES (?, ?, NULL, ?, ?, 'WITHDRAW', ?, ?, ?, 0)`
    ).run(
      newSyncId(),
      nowIso,
      todayStr,
      nowIso,
      dream.target_amount,
      `Реализация мечты: ${dream.title}`,
      dream.id
    );

    db.prepare('UPDATE dreams SET achieved = 1, is_primary = 0, updated_at = ? WHERE id = ?').run(
      nowIso,
      id
    );
    const nextDream = db
      .prepare(
        'SELECT id FROM dreams WHERE achieved = 0 AND deleted_at IS NULL ORDER BY id ASC LIMIT 1'
      )
      .get() as { id: number } | undefined;
    if (nextDream) {
      db.prepare('UPDATE dreams SET is_primary = 1, updated_at = ? WHERE id = ?').run(
        nowIso,
        nextDream.id
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function deleteDream(db: SqliteDatabase, id: number): void {
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE dreams SET deleted_at = ?, is_primary = 0, updated_at = ? WHERE id = ?').run(
    nowIso,
    nowIso,
    id
  );
}

function parseCheckinRow(r: any): DailyCheckin {
  let factors: string[] = [];
  try {
    const parsed = JSON.parse(r.factors_json || '[]');
    if (Array.isArray(parsed)) factors = parsed.map(String);
  } catch {
    factors = [];
  }
  return {
    id: Number(r.id),
    date: String(r.date),
    mood: Math.max(1, Math.min(5, Math.round(Number(r.mood) || 3))),
    energy: Math.max(1, Math.min(5, Math.round(Number(r.energy) || 3))),
    focus_clarity: String(r.focus_clarity || 'НОРМА'),
    sleep_quality: String(r.sleep_quality || 'НОРМА'),
    factors,
    note: String(r.note || ''),
    updated_at: String(r.updated_at || r.created_at || ''),
    created_at: String(r.created_at || ''),
  };
}

export function getCheckinByDate(db: SqliteDatabase, date: string): DailyCheckin | null {
  const row = db
    .prepare('SELECT * FROM daily_checkins WHERE date = ? AND deleted_at IS NULL')
    .get(date) as any;
  return row ? parseCheckinRow(row) : null;
}

export function getRecentCheckins(db: SqliteDatabase, days = 30): DailyCheckin[] {
  const limitDays = Math.max(1, Math.min(365, Math.trunc(days)));
  const startDate = addDays(fmtDate(new Date()), -(limitDays - 1));
  const rows = db
    .prepare(
      'SELECT * FROM daily_checkins WHERE date >= ? AND deleted_at IS NULL ORDER BY date DESC'
    )
    .all(startDate) as any[];
  return rows.map(parseCheckinRow);
}

export function upsertDailyCheckin(
  db: SqliteDatabase,
  input: {
    date: string;
    mood: number;
    energy: number;
    focus_clarity: string;
    sleep_quality: string;
    factors: string[];
    note?: string;
  }
): DailyCheckin {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) {
    throw new Error('Некорректный формат даты чек-ина.');
  }
  const mood = Math.max(1, Math.min(5, Math.round(Number(input.mood) || 3)));
  const energy = Math.max(1, Math.min(5, Math.round(Number(input.energy) || 3)));
  const focusClarity = String(input.focus_clarity || 'НОРМА').trim() || 'НОРМА';
  const sleepQuality = String(input.sleep_quality || 'НОРМА').trim() || 'НОРМА';
  const factorsJson = JSON.stringify(
    Array.isArray(input.factors) ? input.factors.map((f) => String(f).trim()).filter(Boolean) : []
  );
  const note = String(input.note || '').trim().slice(0, 240);
  const nowIso = new Date().toISOString();

  const existing = db
    .prepare('SELECT id FROM daily_checkins WHERE date = ?')
    .get(input.date) as { id: number } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE daily_checkins
       SET updated_at = ?, deleted_at = NULL, mood = ?, energy = ?, focus_clarity = ?, sleep_quality = ?, factors_json = ?, note = ?
       WHERE id = ?`
    ).run(nowIso, mood, energy, focusClarity, sleepQuality, factorsJson, note, existing.id);
    const updated = db.prepare('SELECT * FROM daily_checkins WHERE id = ?').get(existing.id);
    return parseCheckinRow(updated);
  }

  const res = db
    .prepare(
      `INSERT INTO daily_checkins (sync_id, updated_at, deleted_at, date, mood, energy, focus_clarity, sleep_quality, factors_json, note, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      newSyncId(),
      nowIso,
      input.date,
      mood,
      energy,
      focusClarity,
      sleepQuality,
      factorsJson,
      note,
      nowIso
    );
  const created = db.prepare('SELECT * FROM daily_checkins WHERE id = ?').get(res.lastInsertRowid);
  return parseCheckinRow(created);
}
