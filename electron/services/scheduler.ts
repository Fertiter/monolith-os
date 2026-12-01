import type { SqliteDatabase } from '../db/seed';
import { materializeWeeklyTemplateRange } from '../db/coreOps';
import type { Task } from '../types';
import { fmtDate, getNumericSetting, getSettingValue } from './analytics';
import { sendWindowsToast } from './notifications';

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Runs Strict Mode transitions and fires Windows Toast alerts:
 * - Marks PENDING -> ACTIVE when inside [start_time, end_time)
 * - Marks PENDING/ACTIVE -> FAILED when current time >= end_time (if strict_mode enabled)
 * - Notifies 5 minutes before slot start, on slot end/fail, and on daily spend budget exceedance.
 */
export function runStrictModeTick(db: SqliteDatabase): { changed: boolean } {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayStr = fmtDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const strictMode = getSettingValue(db, 'strict_mode', 'true') === 'true';
  const notificationsEnabled = getSettingValue(db, 'notifications_enabled', 'true') === 'true';
  const autoApplyTemplate = getSettingValue(db, 'auto_apply_weekly_template', 'true') === 'true';
  const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);
  const currency = getSettingValue(db, 'currency_symbol', 'BYN');

  let changed = false;

  if (autoApplyTemplate) {
    const { createdCount } = materializeWeeklyTemplateRange(db, todayStr, 7);
    if (createdCount > 0) changed = true;
  }

  // Auto-fail any overdue tasks on past days that stayed PENDING or ACTIVE
  if (strictMode) {
    const pastOverdue = db
      .prepare(
        `UPDATE tasks
         SET status = 'FAILED', updated_at = ?
         WHERE date < ? AND deleted_at IS NULL AND status IN ('PENDING', 'ACTIVE')`
      )
      .run(nowIso, todayStr);
    if (Number(pastOverdue.changes) > 0) changed = true;
  }

  const todayTasks = db
    .prepare('SELECT * FROM tasks WHERE date = ? AND deleted_at IS NULL ORDER BY start_time ASC')
    .all(todayStr) as Task[];

  const updateStatus = db.prepare('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?');

  for (const task of todayTasks) {
    if (task.status === 'DONE' || task.status === 'FAILED') continue;

    const startMin = parseMinutes(task.start_time);
    const endMin = parseMinutes(task.end_time);

    // 5-minute pre-start warning notification
    const minsToStart = startMin - nowMinutes;
    if (task.status === 'PENDING' && minsToStart > 0 && minsToStart <= 5) {
      sendWindowsToast(
        `pre-${todayStr}-${task.id}`,
        `Через ${minsToStart} мин старт слота`,
        `${task.start_time}–${task.end_time} · ${task.title}`,
        notificationsEnabled
      );
    }

    // Slot activation
    if (task.status === 'PENDING' && nowMinutes >= startMin && nowMinutes < endMin) {
      updateStatus.run('ACTIVE', nowIso, task.id);
      changed = true;
    }

    // Slot expiration -> Strict Mode auto-FAIL
    if (nowMinutes >= endMin) {
      if (strictMode && task.strict_locked === 1) {
        updateStatus.run('FAILED', nowIso, task.id);
        changed = true;
        sendWindowsToast(
          `end-fail-${todayStr}-${task.id}`,
          `СЛОТ ПРОВАЛЕН (STRICT MODE)`,
          `${task.start_time}–${task.end_time} · ${task.title} зафиксирован как FAILED`,
          notificationsEnabled
        );
      } else {
        sendWindowsToast(
          `end-${todayStr}-${task.id}`,
          `Время слота истекло`,
          `${task.start_time}–${task.end_time} · ${task.title}`,
          notificationsEnabled
        );
      }
    }
  }

  // Daily budget check (exclude INVESTMENT from daily limit violation)
  const spendRow = db
    .prepare(
      "SELECT SUM(amount) as exp FROM transactions WHERE date = ? AND type = 'EXPENSE' AND necessity != 'INVESTMENT' AND deleted_at IS NULL"
    )
    .get(todayStr) as { exp: number | null };
  const todaySpend = Math.round((spendRow.exp || 0) * 100) / 100;
  if (todaySpend > dailyLimit) {
    sendWindowsToast(
      `budget-over-${todayStr}`,
      `ДНЕВНОЙ ЛИМИТ ПРЕВЫШЕН`,
      `Потрачено ${todaySpend} ${currency} при лимите ${dailyLimit} ${currency}`,
      notificationsEnabled
    );
  }

  return { changed };
}
