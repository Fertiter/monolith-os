import type { SqliteDatabase } from './seed';

export function newSyncId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const SYNC_TABLES = [
  'tasks',
  'weekly_template_slots',
  'habits',
  'habit_logs',
  'relapses',
  'urge_logs',
  'transactions',
  'dreams',
  'savings_operations',
  'ai_audits',
  'daily_checkins',
] as const;

export const SYNCABLE_SETTING_KEYS = [
  'daily_spend_limit',
  'starting_balance',
  'currency_symbol',
  'heatmap_start_date',
  'onboarding_completed',
  'user_name',
  'user_age',
  'user_occupation',
  'wake_time',
  'sleep_time',
  'ai_provider',
  'ai_api_key',
  'ai_base_url',
  'ai_model',
  'strict_mode',
  'day_start_hour',
  'day_end_hour',
  'ui_theme',
  'ui_compact',
  'auto_apply_weekly_template',
] as const;

export function ensureSyncSchema(
  db: SqliteDatabase,
  defaultRole: 'PC' | 'ANDROID' = 'PC',
  backfillSettings = true
): void {
  const nowIso = new Date().toISOString();

  for (const tbl of SYNC_TABLES) {
    const cols = db.prepare(`PRAGMA table_info(${tbl})`).all() as Array<{ name: string }>;
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('sync_id')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN sync_id TEXT`);
    }
    if (!colNames.has('updated_at')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN updated_at TEXT`);
    }
    if (!colNames.has('deleted_at')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN deleted_at TEXT`);
    }
    if (tbl === 'tasks' && !colNames.has('template_sync_id')) {
      db.exec(`ALTER TABLE tasks ADD COLUMN template_sync_id TEXT`);
    }
  }

  // Backfill NULL sync_id & updated_at cleanly
  const habitsMissing = db
    .prepare('SELECT id, created_at, active FROM habits WHERE sync_id IS NULL OR updated_at IS NULL')
    .all() as Array<{ id: number; created_at: string; active: number }>;
  const updHabit = db.prepare(
    'UPDATE habits SET sync_id = COALESCE(sync_id, ?), updated_at = COALESCE(updated_at, ?), deleted_at = CASE WHEN active = 0 AND deleted_at IS NULL THEN ? ELSE deleted_at END WHERE id = ?'
  );
  for (const h of habitsMissing) {
    updHabit.run(newSyncId(), h.created_at || nowIso, h.created_at || nowIso, h.id);
  }

  const habitSyncRows = db
    .prepare('SELECT id, sync_id FROM habits')
    .all() as Array<{ id: number; sync_id: string }>;
  const habitSyncMap = new Map(habitSyncRows.map((r) => [r.id, r.sync_id]));

  const logsMissing = db
    .prepare('SELECT id, habit_id, date, logged_at FROM habit_logs WHERE sync_id IS NULL OR updated_at IS NULL')
    .all() as Array<{ id: number; habit_id: number; date: string; logged_at: string }>;
  const updLog = db.prepare(
    'UPDATE habit_logs SET sync_id = COALESCE(sync_id, ?), updated_at = COALESCE(updated_at, ?) WHERE id = ?'
  );
  for (const l of logsMissing) {
    const hSid = habitSyncMap.get(l.habit_id) || String(l.habit_id);
    updLog.run(`${hSid}::${l.date}`, l.logged_at || nowIso, l.id);
  }

  const genericBackfill: Array<{ table: string; tsCol: string }> = [
    { table: 'tasks', tsCol: 'created_at' },
    { table: 'weekly_template_slots', tsCol: 'created_at' },
    { table: 'relapses', tsCol: 'occurred_at' },
    { table: 'urge_logs', tsCol: 'occurred_at' },
    { table: 'transactions', tsCol: 'timestamp' },
    { table: 'dreams', tsCol: 'created_at' },
    { table: 'savings_operations', tsCol: 'timestamp' },
    { table: 'ai_audits', tsCol: 'created_at' },
  ];

  for (const g of genericBackfill) {
    const rows = db
      .prepare(`SELECT id, ${g.tsCol} as ts FROM ${g.table} WHERE sync_id IS NULL OR updated_at IS NULL`)
      .all() as Array<{ id: number; ts: string | null }>;
    const stmt = db.prepare(
      `UPDATE ${g.table} SET sync_id = COALESCE(sync_id, ?), updated_at = COALESCE(updated_at, ?) WHERE id = ?`
    );
    for (const r of rows) {
      stmt.run(newSyncId(), r.ts || nowIso, r.id);
    }
  }

  const checkinsMissing = db
    .prepare('SELECT id, date, created_at FROM daily_checkins WHERE sync_id IS NULL OR updated_at IS NULL')
    .all() as Array<{ id: number; date: string; created_at: string }>;
  const updCheckin = db.prepare(
    'UPDATE daily_checkins SET sync_id = COALESCE(sync_id, ?), updated_at = COALESCE(updated_at, ?) WHERE id = ?'
  );
  for (const c of checkinsMissing) {
    updCheckin.run(`checkin::${c.date}`, c.created_at || nowIso, c.id);
  }

  for (const tbl of SYNC_TABLES) {
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_${tbl}_sync_id ON ${tbl}(sync_id)`);
  }

  // Ensure device_id and role exist cleanly
  const devRow = db
    .prepare("SELECT value FROM settings WHERE key = 'sync_device_id'")
    .get() as { value: string } | undefined;
  if (!devRow || !devRow.value) {
    db.prepare(
      `INSERT INTO settings (key, value) VALUES ('sync_device_id', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(`${defaultRole.toLowerCase()}-${newSyncId().slice(0, 8)}`);
  }

  const roleRow = db
    .prepare("SELECT value FROM settings WHERE key = 'sync_role'")
    .get() as { value: string } | undefined;
  if (!roleRow || !roleRow.value) {
    db.prepare(
      `INSERT INTO settings (key, value) VALUES ('sync_role', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(defaultRole);
  }

  // Ensure pre-sync profiles that already completed onboarding carry a settings timestamp
  if (backfillSettings) {
    const onbRow = db
      .prepare("SELECT value FROM settings WHERE key = 'onboarding_completed'")
      .get() as { value: string } | undefined;
    const settingsTsRow = db
      .prepare("SELECT value FROM settings WHERE key = 'settings_updated_at'")
      .get() as { value: string } | undefined;
    if (onbRow?.value === 'true' && (!settingsTsRow || !settingsTsRow.value)) {
      db.prepare(
        `INSERT INTO settings (key, value) VALUES ('settings_updated_at', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(nowIso);
    }
  }
}

export interface SyncSnapshotPayload {
  version: 1;
  sourceDeviceId: string;
  sourceRole: 'PC' | 'ANDROID';
  exportedAt: string;
  settingsUpdatedAt: string;
  settings: Record<string, string>;
  tasks: any[];
  weeklyTemplateSlots?: any[];
  habits: any[];
  habitLogs: any[];
  relapses: any[];
  urgeLogs: any[];
  transactions: any[];
  dreams: any[];
  savingsOperations: any[];
  aiAudits: any[];
  dailyCheckins?: any[];
}

export function buildSyncSnapshot(db: SqliteDatabase): SyncSnapshotPayload {
  ensureSyncSchema(db, 'PC', false);
  const sRows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const sMap = new Map(sRows.map((r) => [r.key, r.value]));

  const settingsOut: Record<string, string> = {};
  for (const k of SYNCABLE_SETTING_KEYS) {
    if (sMap.has(k)) settingsOut[k] = sMap.get(k)!;
  }

  const habitRows = db.prepare('SELECT * FROM habits').all() as any[];
  const habitSyncById = new Map<number, string>(habitRows.map((h) => [h.id, h.sync_id]));

  const dreamRows = db.prepare('SELECT * FROM dreams').all() as any[];
  const dreamSyncById = new Map<number, string>(dreamRows.map((d) => [d.id, d.sync_id]));

  const habitLogs = (db.prepare('SELECT * FROM habit_logs').all() as any[]).map((r) => ({
    ...r,
    habit_sync_id: habitSyncById.get(r.habit_id) || null,
  }));

  const relapses = (db.prepare('SELECT * FROM relapses').all() as any[]).map((r) => ({
    ...r,
    habit_sync_id: habitSyncById.get(r.habit_id) || null,
  }));

  const urgeLogs = (db.prepare('SELECT * FROM urge_logs').all() as any[]).map((r) => ({
    ...r,
    habit_sync_id: habitSyncById.get(r.habit_id) || null,
  }));

  const savingsOperations = (db.prepare('SELECT * FROM savings_operations').all() as any[]).map(
    (r) => ({
      ...r,
      dream_sync_id: r.dream_id ? dreamSyncById.get(r.dream_id) || null : null,
    })
  );

  return {
    version: 1,
    sourceDeviceId: sMap.get('sync_device_id') || 'unknown',
    sourceRole: sMap.get('sync_role') === 'ANDROID' ? 'ANDROID' : 'PC',
    exportedAt: new Date().toISOString(),
    settingsUpdatedAt: sMap.get('settings_updated_at') || '',
    settings: settingsOut,
    tasks: db.prepare('SELECT * FROM tasks').all(),
    weeklyTemplateSlots: db.prepare('SELECT * FROM weekly_template_slots').all(),
    habits: habitRows,
    habitLogs,
    relapses,
    urgeLogs,
    transactions: db.prepare('SELECT * FROM transactions').all(),
    dreams: dreamRows,
    savingsOperations,
    aiAudits: db.prepare('SELECT * FROM ai_audits').all(),
    dailyCheckins: db.prepare('SELECT * FROM daily_checkins').all(),
  };
}

function asArr(v: any): any[] {
  return Array.isArray(v) ? v : [];
}

function sStr(v: any, fb = ''): string {
  if (typeof v === 'string') return v;
  if (v === null || v === undefined) return fb;
  return String(v);
}

function sNum(v: any, fb = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

function sEnum<T extends string>(v: any, allowed: readonly T[], fb: T): T {
  return allowed.includes(v) ? (v as T) : fb;
}

function shouldWin(remoteUpdated: string | null | undefined, localUpdated: string | null | undefined): boolean {
  const r = remoteUpdated || '';
  const l = localUpdated || '';
  return r > l;
}

export function mergeSyncSnapshot(db: SqliteDatabase, remote: SyncSnapshotPayload): number {
  ensureSyncSchema(db, 'PC', false);
  if (!remote || remote.version !== 1 || typeof remote !== 'object') {
    throw new Error('Несовместимый формат пакета синхронизации.');
  }

  let changed = 0;
  const nowFallback = new Date().toISOString();

  db.exec('BEGIN TRANSACTION');
  try {
    // 1. Merge settings via LWW
    const localSettingsUpdated = (
      db.prepare("SELECT value FROM settings WHERE key = 'settings_updated_at'").get() as
        | { value: string }
        | undefined
    )?.value || '';

    const remoteSettingsObj =
      remote.settings && typeof remote.settings === 'object' ? remote.settings : {};

    if (
      typeof remote.settingsUpdatedAt === 'string' &&
      remote.settingsUpdatedAt &&
      shouldWin(remote.settingsUpdatedAt, localSettingsUpdated)
    ) {
      const upsertSetting = db.prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      );
      for (const k of SYNCABLE_SETTING_KEYS) {
        if (remoteSettingsObj[k] !== undefined && remoteSettingsObj[k] !== null) {
          upsertSetting.run(k, String(remoteSettingsObj[k]));
        }
      }
      upsertSetting.run('settings_updated_at', remote.settingsUpdatedAt);
      changed++;
    }

    // 2. Merge Dreams (must precede savings_operations)
    const getDreamBySid = db.prepare('SELECT * FROM dreams WHERE sync_id = ?');
    const insDream = db.prepare(
      `INSERT INTO dreams (sync_id, updated_at, deleted_at, title, target_amount, deadline, motivation_note, is_primary, achieved, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updDream = db.prepare(
      `UPDATE dreams SET updated_at = ?, deleted_at = ?, title = ?, target_amount = ?, deadline = ?, motivation_note = ?, is_primary = ?, achieved = ?
       WHERE id = ?`
    );

    for (const r of asArr(remote.dreams)) {
      if (!r?.sync_id || typeof r.title !== 'string') continue;
      const rUpd = sStr(r.updated_at, sStr(r.created_at, nowFallback));
      const loc = getDreamBySid.get(String(r.sync_id)) as any;
      if (!loc) {
        insDream.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          r.title,
          sNum(r.target_amount, 1000),
          sStr(r.deadline),
          sStr(r.motivation_note),
          r.is_primary ? 1 : 0,
          r.achieved ? 1 : 0,
          sStr(r.created_at, rUpd)
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updDream.run(
          rUpd,
          r.deleted_at ?? null,
          r.title,
          sNum(r.target_amount, loc.target_amount),
          sStr(r.deadline),
          sStr(r.motivation_note),
          r.is_primary ? 1 : 0,
          r.achieved ? 1 : 0,
          loc.id
        );
        changed++;
      }
    }

    // Ensure at most one active primary dream after multi-device merge
    const primaries = db
      .prepare('SELECT id FROM dreams WHERE is_primary = 1 AND deleted_at IS NULL ORDER BY updated_at DESC, id DESC')
      .all() as Array<{ id: number }>;
    if (primaries.length > 1) {
      const keepId = primaries[0].id;
      db.prepare('UPDATE dreams SET is_primary = 0 WHERE is_primary = 1 AND id != ?').run(keepId);
    }

    const dreamIdBySync = new Map<string, number>(
      (db.prepare('SELECT id, sync_id FROM dreams').all() as Array<{ id: number; sync_id: string }>).map(
        (d) => [d.sync_id, d.id]
      )
    );

    // 3. Merge Habits (must precede habit_logs, relapses, urge_logs)
    const getHabitBySid = db.prepare('SELECT * FROM habits WHERE sync_id = ?');
    const insHabit = db.prepare(
      `INSERT INTO habits (sync_id, updated_at, deleted_at, name, type, target_frequency, counter_action, clean_since, best_clean_seconds, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updHabit = db.prepare(
      `UPDATE habits SET updated_at = ?, deleted_at = ?, name = ?, type = ?, target_frequency = ?, counter_action = ?, clean_since = ?, best_clean_seconds = ?, active = ?
       WHERE id = ?`
    );

    for (const r of asArr(remote.habits)) {
      if (!r?.sync_id || typeof r.name !== 'string') continue;
      const hType = sEnum(r.type, ['POSITIVE', 'NEGATIVE'] as const, 'POSITIVE');
      const rUpd = sStr(r.updated_at, sStr(r.created_at, nowFallback));
      const loc = getHabitBySid.get(String(r.sync_id)) as any;
      if (!loc) {
        insHabit.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          r.name,
          hType,
          sStr(r.target_frequency, 'DAILY'),
          sStr(r.counter_action),
          r.clean_since ?? null,
          sNum(r.best_clean_seconds, 0),
          r.deleted_at ? 0 : r.active ?? 1,
          sStr(r.created_at, rUpd)
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updHabit.run(
          rUpd,
          r.deleted_at ?? null,
          r.name,
          hType,
          sStr(r.target_frequency, 'DAILY'),
          sStr(r.counter_action),
          r.clean_since ?? null,
          Math.max(Number(loc.best_clean_seconds || 0), sNum(r.best_clean_seconds, 0)),
          r.deleted_at ? 0 : r.active ?? 1,
          loc.id
        );
        changed++;
      }
    }

    const habitIdBySync = new Map<string, number>(
      (db.prepare('SELECT id, sync_id FROM habits').all() as Array<{ id: number; sync_id: string }>).map(
        (h) => [h.sync_id, h.id]
      )
    );

    // 4. Merge Tasks (Strict-mode aware: remote DONE with completed_at beats offline auto-FAILED)
    const getTaskBySid = db.prepare('SELECT * FROM tasks WHERE sync_id = ?');
    const insTask = db.prepare(
      `INSERT INTO tasks (sync_id, updated_at, deleted_at, title, date, start_time, end_time, status, strict_locked, category, notes, completed_at, template_sync_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updTask = db.prepare(
      `UPDATE tasks SET updated_at = ?, deleted_at = ?, title = ?, date = ?, start_time = ?, end_time = ?, status = ?, strict_locked = ?, category = ?, notes = ?, completed_at = ?, template_sync_id = ?
       WHERE id = ?`
    );

    for (const r of asArr(remote.tasks)) {
      if (!r?.sync_id || typeof r.title !== 'string' || !r.date) continue;
      const tStatus = sEnum(r.status, ['PENDING', 'ACTIVE', 'DONE', 'FAILED'] as const, 'PENDING');
      const rUpd = sStr(r.updated_at, sStr(r.created_at, nowFallback));
      const loc = getTaskBySid.get(String(r.sync_id)) as any;
      if (!loc) {
        insTask.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          r.title,
          String(r.date),
          sStr(r.start_time, '09:00'),
          sStr(r.end_time, '10:00'),
          tStatus,
          r.strict_locked ? 1 : 0,
          sStr(r.category, 'ФОКУС'),
          sStr(r.notes),
          r.completed_at ?? null,
          r.template_sync_id ? String(r.template_sync_id) : null,
          sStr(r.created_at, rUpd)
        );
        changed++;
      } else {
        // Deletion tombstone must never be resurrected by offline auto-FAILED
        const deletionProtectsAgainstAutoFail =
          Boolean(loc.deleted_at) && !r.deleted_at && tStatus === 'FAILED' && !r.completed_at;
        const remoteDoneBeatsLocalFail =
          !loc.deleted_at &&
          loc.status === 'FAILED' &&
          tStatus === 'DONE' &&
          Boolean(r.completed_at) &&
          !r.deleted_at;
        const localDoneProtectsAgainstRemoteFail =
          loc.status === 'DONE' && tStatus === 'FAILED' && Boolean(loc.completed_at) && !r.deleted_at;

        if (
          !deletionProtectsAgainstAutoFail &&
          !localDoneProtectsAgainstRemoteFail &&
          (remoteDoneBeatsLocalFail || shouldWin(rUpd, loc.updated_at))
        ) {
          updTask.run(
            remoteDoneBeatsLocalFail && !shouldWin(rUpd, loc.updated_at)
              ? nowFallback
              : rUpd,
            r.deleted_at ?? null,
            r.title,
            String(r.date),
            sStr(r.start_time, loc.start_time),
            sStr(r.end_time, loc.end_time),
            tStatus,
            r.strict_locked ? 1 : 0,
            sStr(r.category, 'ФОКУС'),
            sStr(r.notes),
            r.completed_at ?? null,
            r.template_sync_id ? String(r.template_sync_id) : loc.template_sync_id ?? null,
            loc.id
          );
          changed++;
        }
      }
    }

    // 5. Merge Habit Logs
    const getLogBySid = db.prepare('SELECT * FROM habit_logs WHERE sync_id = ?');
    const getLogByPair = db.prepare('SELECT * FROM habit_logs WHERE habit_id = ? AND date = ?');
    const insLog = db.prepare(
      `INSERT INTO habit_logs (sync_id, updated_at, deleted_at, habit_id, date, completed, logged_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const updLog = db.prepare(
      `UPDATE habit_logs SET sync_id = ?, updated_at = ?, deleted_at = ?, completed = ?, logged_at = ?
       WHERE id = ?`
    );

    for (const r of asArr(remote.habitLogs)) {
      const localHabitId = r?.habit_sync_id ? habitIdBySync.get(String(r.habit_sync_id)) : undefined;
      if (!localHabitId || !r?.sync_id || !r.date) continue;
      const rDate = String(r.date);
      const rLoggedAt = sStr(r.logged_at, nowFallback);
      const rUpd = sStr(r.updated_at, rLoggedAt);
      const loc = (getLogBySid.get(String(r.sync_id)) || getLogByPair.get(localHabitId, rDate)) as any;
      if (!loc) {
        insLog.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          localHabitId,
          rDate,
          r.completed ? 1 : 0,
          rLoggedAt
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updLog.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          r.completed ? 1 : 0,
          rLoggedAt,
          loc.id
        );
        changed++;
      }
    }

    // 6. Merge Relapses
    const getRelSid = db.prepare('SELECT * FROM relapses WHERE sync_id = ?');
    const insRel = db.prepare(
      `INSERT INTO relapses (sync_id, updated_at, deleted_at, habit_id, occurred_at, date, hour_of_day, day_of_week, time_of_day, trigger, counter_action_used, previous_clean_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const r of asArr(remote.relapses)) {
      const localHabitId = r?.habit_sync_id ? habitIdBySync.get(String(r.habit_sync_id)) : undefined;
      if (!localHabitId || !r?.sync_id || !r.date) continue;
      const rOccurred = sStr(r.occurred_at, nowFallback);
      const rUpd = sStr(r.updated_at, rOccurred);
      const loc = getRelSid.get(String(r.sync_id)) as any;
      if (!loc) {
        insRel.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          localHabitId,
          rOccurred,
          String(r.date),
          Math.max(0, Math.min(23, Math.trunc(sNum(r.hour_of_day, 0)))),
          Math.max(0, Math.min(6, Math.trunc(sNum(r.day_of_week, 0)))),
          sEnum(r.time_of_day, ['Утро', 'День', 'Вечер', 'Ночь'] as const, 'Вечер'),
          sEnum(r.trigger, ['Стресс', 'Усталость', 'Скука', 'Окружение', 'Позднее время'] as const, 'Стресс'),
          sStr(r.counter_action_used),
          sNum(r.previous_clean_seconds, 0)
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        db.prepare('UPDATE relapses SET updated_at = ?, deleted_at = ? WHERE id = ?').run(
          rUpd,
          r.deleted_at ?? null,
          loc.id
        );
        changed++;
      }
    }

    // 7. Merge Urge Logs
    const getUrgeSid = db.prepare('SELECT * FROM urge_logs WHERE sync_id = ?');
    const insUrge = db.prepare(
      `INSERT INTO urge_logs (sync_id, updated_at, deleted_at, habit_id, occurred_at, date, note)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const updUrge = db.prepare(
      'UPDATE urge_logs SET updated_at = ?, deleted_at = ?, note = ? WHERE id = ?'
    );
    for (const r of asArr(remote.urgeLogs)) {
      const localHabitId = r?.habit_sync_id ? habitIdBySync.get(r.habit_sync_id) : undefined;
      if (!localHabitId || !r?.sync_id || !r.date) continue;
      const rUpd = sStr(r.updated_at, sStr(r.occurred_at, nowFallback));
      const loc = getUrgeSid.get(String(r.sync_id)) as any;
      if (!loc) {
        insUrge.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          localHabitId,
          sStr(r.occurred_at, rUpd),
          String(r.date),
          sStr(r.note)
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updUrge.run(rUpd, r.deleted_at ?? null, sStr(r.note), loc.id);
        changed++;
      }
    }

    // 8. Merge Transactions
    const getTxSid = db.prepare('SELECT * FROM transactions WHERE sync_id = ?');
    const insTx = db.prepare(
      `INSERT INTO transactions (sync_id, updated_at, deleted_at, date, timestamp, type, amount, category, necessity, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updTx = db.prepare(
      `UPDATE transactions SET updated_at = ?, deleted_at = ?, date = ?, type = ?, amount = ?, category = ?, necessity = ?, description = ?
       WHERE id = ?`
    );
    for (const r of asArr(remote.transactions)) {
      if (!r?.sync_id || !r.date) continue;
      const tType = sEnum(r.type, ['INCOME', 'EXPENSE'] as const, 'EXPENSE');
      const tNec = sEnum(
        r.necessity,
        ['ESSENTIAL', 'WASTE', 'INVESTMENT', 'INCOME'] as const,
        tType === 'INCOME' ? 'INCOME' : 'ESSENTIAL'
      );
      const rUpd = sStr(r.updated_at, sStr(r.timestamp, nowFallback));
      const loc = getTxSid.get(String(r.sync_id)) as any;
      if (!loc) {
        insTx.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          String(r.date),
          sStr(r.timestamp, rUpd),
          tType,
          sNum(r.amount, 0),
          sStr(r.category, 'Прочее'),
          tNec,
          sStr(r.description)
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updTx.run(
          rUpd,
          r.deleted_at ?? null,
          String(r.date),
          tType,
          sNum(r.amount, loc.amount),
          sStr(r.category, 'Прочее'),
          tNec,
          sStr(r.description),
          loc.id
        );
        changed++;
      }
    }

    // 9. Merge Savings Operations
    const getSavSid = db.prepare('SELECT * FROM savings_operations WHERE sync_id = ?');
    const insSav = db.prepare(
      `INSERT INTO savings_operations (sync_id, updated_at, deleted_at, date, timestamp, type, amount, purpose, dream_id, affects_balance)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updSav = db.prepare(
      `UPDATE savings_operations SET updated_at = ?, deleted_at = ?, date = ?, type = ?, amount = ?, purpose = ?, dream_id = ?, affects_balance = ?
       WHERE id = ?`
    );
    for (const r of asArr(remote.savingsOperations)) {
      if (!r?.sync_id || !r.date) continue;
      const sType = sEnum(r.type, ['DEPOSIT', 'WITHDRAW'] as const, 'DEPOSIT');
      const rUpd = sStr(r.updated_at, sStr(r.timestamp, nowFallback));
      const localDreamId = r.dream_sync_id ? dreamIdBySync.get(r.dream_sync_id) ?? null : null;
      const loc = getSavSid.get(String(r.sync_id)) as any;
      if (!loc) {
        insSav.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          String(r.date),
          sStr(r.timestamp, rUpd),
          sType,
          sNum(r.amount, 0),
          sStr(r.purpose, 'Операция'),
          localDreamId,
          r.affects_balance ? 1 : 0
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updSav.run(
          rUpd,
          r.deleted_at ?? null,
          String(r.date),
          sType,
          sNum(r.amount, loc.amount),
          sStr(r.purpose, 'Операция'),
          localDreamId,
          r.affects_balance ? 1 : 0,
          loc.id
        );
        changed++;
      }
    }

    // 10. Merge AI Audits
    const getAudSid = db.prepare('SELECT * FROM ai_audits WHERE sync_id = ?');
    const insAud = db.prepare(
      `INSERT INTO ai_audits (sync_id, updated_at, deleted_at, period_type, period_start, period_end, summary, correlations_json, correction_plan_json, stress_resilience, impulsivity, willpower, financial_rationality, consistency, provider, model, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updAud = db.prepare(
      'UPDATE ai_audits SET updated_at = ?, deleted_at = ? WHERE id = ?'
    );
    for (const r of asArr(remote.aiAudits)) {
      if (!r?.sync_id || typeof r.summary !== 'string') continue;
      const pType = sEnum(r.period_type, ['WEEK', 'MONTH', 'AD_HOC', 'SCHEDULE'] as const, 'AD_HOC');
      const rUpd = sStr(r.updated_at, sStr(r.created_at, nowFallback));
      const loc = getAudSid.get(String(r.sync_id)) as any;
      if (!loc) {
        insAud.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          pType,
          sStr(r.period_start),
          sStr(r.period_end),
          r.summary,
          sStr(r.correlations_json, '[]'),
          sStr(r.correction_plan_json, '[]'),
          sNum(r.stress_resilience, 50),
          sNum(r.impulsivity, 50),
          sNum(r.willpower, 50),
          sNum(r.financial_rationality, 50),
          sNum(r.consistency, 50),
          sStr(r.provider, 'local'),
          sStr(r.model, 'monolith'),
          sStr(r.created_at, rUpd)
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updAud.run(rUpd, r.deleted_at ?? null, loc.id);
        changed++;
      }
    }

    // 11. Merge Daily Check-ins (mood/energy/focus/sleep/factors)
    const getCheckinByDate = db.prepare('SELECT * FROM daily_checkins WHERE date = ?');
    const insCheckin = db.prepare(
      `INSERT INTO daily_checkins (sync_id, updated_at, deleted_at, date, mood, energy, focus_clarity, sleep_quality, factors_json, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updCheckin = db.prepare(
      `UPDATE daily_checkins
       SET sync_id = ?, updated_at = ?, deleted_at = ?, mood = ?, energy = ?, focus_clarity = ?, sleep_quality = ?, factors_json = ?, note = ?
       WHERE id = ?`
    );
    for (const r of asArr(remote.dailyCheckins)) {
      if (!r?.date) continue;
      const dStr = String(r.date);
      const rSid = sStr(r.sync_id, `checkin::${dStr}`);
      const rUpd = sStr(r.updated_at, sStr(r.created_at, nowFallback));
      const mood = Math.max(1, Math.min(5, Math.round(sNum(r.mood, 3))));
      const energy = Math.max(1, Math.min(5, Math.round(sNum(r.energy, 3))));
      const loc = getCheckinByDate.get(dStr) as any;
      if (!loc) {
        insCheckin.run(
          rSid,
          rUpd,
          r.deleted_at ?? null,
          dStr,
          mood,
          energy,
          sStr(r.focus_clarity, 'Норма'),
          sStr(r.sleep_quality, 'Норма'),
          sStr(r.factors_json, '[]'),
          sStr(r.note),
          sStr(r.created_at, rUpd)
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updCheckin.run(
          rSid,
          rUpd,
          r.deleted_at ?? null,
          mood,
          energy,
          sStr(r.focus_clarity, 'Норма'),
          sStr(r.sleep_quality, 'Норма'),
          sStr(r.factors_json, '[]'),
          sStr(r.note),
          loc.id
        );
        changed++;
      }
    }

    // 12. Merge Weekly Template Slots
    const getTplBySid = db.prepare('SELECT * FROM weekly_template_slots WHERE sync_id = ?');
    const insTpl = db.prepare(
      `INSERT INTO weekly_template_slots (sync_id, updated_at, deleted_at, day_of_week, title, start_time, end_time, category, notes, strict_locked, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updTpl = db.prepare(
      `UPDATE weekly_template_slots
       SET updated_at = ?, deleted_at = ?, day_of_week = ?, title = ?, start_time = ?, end_time = ?, category = ?, notes = ?, strict_locked = ?, active = ?
       WHERE id = ?`
    );

    for (const r of asArr(remote.weeklyTemplateSlots)) {
      if (!r?.sync_id || typeof r.title !== 'string') continue;
      const dow = Math.max(0, Math.min(6, Math.round(sNum(r.day_of_week, 0))));
      const rUpd = sStr(r.updated_at, sStr(r.created_at, nowFallback));
      const loc = getTplBySid.get(String(r.sync_id)) as any;
      if (!loc) {
        insTpl.run(
          String(r.sync_id),
          rUpd,
          r.deleted_at ?? null,
          dow,
          r.title,
          sStr(r.start_time, '09:00'),
          sStr(r.end_time, '10:00'),
          sStr(r.category, 'ФОКУС'),
          sStr(r.notes),
          r.strict_locked === 0 ? 0 : 1,
          r.active === 0 ? 0 : 1,
          sStr(r.created_at, rUpd)
        );
        changed++;
      } else if (shouldWin(rUpd, loc.updated_at)) {
        updTpl.run(
          rUpd,
          r.deleted_at ?? null,
          dow,
          r.title,
          sStr(r.start_time, loc.start_time),
          sStr(r.end_time, loc.end_time),
          sStr(r.category, 'ФОКУС'),
          sStr(r.notes),
          r.strict_locked === 0 ? 0 : 1,
          r.active === 0 ? 0 : 1,
          loc.id
        );
        changed++;
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return changed;
}
