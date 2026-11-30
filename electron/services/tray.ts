import { BrowserWindow, Menu, Tray, app, nativeImage } from 'electron';
import path from 'node:path';
import type { SqliteDatabase } from '../db/seed';
import { fmtDate, getNumericSetting } from './analytics';
import type { Task } from '../types';

let tray: Tray | null = null;
let lastIconKey: 'idle' | 'active' | 'alert' | '' = '';
let lastMenuSig = '';

function resolveAssetPath(fileName: string): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app.asar', 'build', fileName);
  }
  return path.join(app.getAppPath(), 'build', fileName);
}

function getTrayIcon(variant: 'idle' | 'active' | 'alert') {
  const file =
    variant === 'active'
      ? 'tray-active.png'
      : variant === 'alert'
      ? 'tray-alert.png'
      : 'tray-idle.png';
  const img = nativeImage.createFromPath(resolveAssetPath(file));
  return img.resize({ width: 16, height: 16 });
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function createTray(
  getWindow: () => BrowserWindow | null,
  onQuit: () => void,
  onTriggerLockIn: () => void
): Tray {
  if (tray) return tray;
  tray = new Tray(getTrayIcon('idle'));
  tray.setToolTip('MONOLITH // DISCIPLINE OS');
  tray.on('double-click', () => {
    const win = getWindow();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });
  tray.on('click', () => {
    const win = getWindow();
    if (win) {
      if (win.isVisible()) {
        win.focus();
      } else {
        win.show();
        win.focus();
      }
    }
  });

  // Initial context menu
  const menu = Menu.buildFromTemplate([
    { label: 'MONOLITH // INITIALIZING', enabled: false },
    { type: 'separator' },
    {
      label: 'Открыть MONOLITH',
      click: () => {
        const win = getWindow();
        if (win) {
          win.show();
          win.focus();
        }
      },
    },
    {
      label: 'Lock-in Mode (текущий слот)',
      click: () => {
        const win = getWindow();
        if (win) {
          win.show();
          win.focus();
          onTriggerLockIn();
        }
      },
    },
    { type: 'separator' },
    { label: 'Выход', click: onQuit },
  ]);
  tray.setContextMenu(menu);
  return tray;
}

export function updateTrayTelemetry(
  db: SqliteDatabase,
  getWindow: () => BrowserWindow | null,
  onQuit: () => void,
  onTriggerLockIn: () => void
): void {
  if (!tray) return;

  const now = new Date();
  const todayStr = fmtDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowSec = now.getSeconds();
  const dailyLimit = getNumericSetting(db, 'daily_spend_limit', 85);
  const currency =
    (db.prepare("SELECT value FROM settings WHERE key = 'currency_symbol'").get() as
      | { value: string }
      | undefined)?.value || 'BYN';

  const todayTasks = db
    .prepare('SELECT * FROM tasks WHERE date = ? AND deleted_at IS NULL ORDER BY start_time ASC')
    .all(todayStr) as Task[];

  const activeTask = todayTasks.find((t) => t.status === 'ACTIVE');
  const nextPending = todayTasks.find(
    (t) => t.status === 'PENDING' && parseMinutes(t.start_time) > nowMin
  );

  const txRow = db
    .prepare(
      "SELECT SUM(amount) as exp FROM transactions WHERE date = ? AND type = 'EXPENSE' AND necessity != 'INVESTMENT' AND deleted_at IS NULL"
    )
    .get(todayStr) as { exp: number | null };
  const todaySpend = Math.round((txRow.exp || 0) * 100) / 100;
  const isOverLimit = todaySpend > dailyLimit;

  let slotLine = 'Нет активного слота';
  let variant: 'idle' | 'active' | 'alert' = isOverLimit ? 'alert' : 'idle';

  if (activeTask) {
    const endMin = parseMinutes(activeTask.end_time);
    const remTotalSec = Math.max(0, (endMin - nowMin) * 60 - nowSec);
    const mm = Math.floor(remTotalSec / 60);
    const ss = remTotalSec % 60;
    slotLine = `АКТИВЕН: ${activeTask.title.slice(0, 26)} [${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}]`;
    variant = isOverLimit ? 'alert' : 'active';
  } else if (nextPending) {
    const waitMin = parseMinutes(nextPending.start_time) - nowMin;
    slotLine = `СЛЕДУЮЩИЙ (${nextPending.start_time}): через ${waitMin} мин`;
  }

  const limitStatus = isOverLimit ? 'ПРЕВЫШЕН' : 'НОРМА';
  const spendLine = `ЛИМИТ: ${todaySpend}/${dailyLimit} ${currency} (${limitStatus})`;

  const menuSig = `${slotLine}|${spendLine}|${Boolean(activeTask)}`;
  if (variant !== lastIconKey) {
    tray.setImage(getTrayIcon(variant));
    lastIconKey = variant;
  }

  if (menuSig === lastMenuSig) return;
  lastMenuSig = menuSig;

  tray.setToolTip(`MONOLITH\n${slotLine}\n${spendLine}`);

  const menu = Menu.buildFromTemplate([
    { label: slotLine, enabled: false },
    { label: spendLine, enabled: false },
    { type: 'separator' },
    {
      label: 'Открыть окно',
      click: () => {
        const win = getWindow();
        if (win) {
          win.show();
          win.focus();
        }
      },
    },
    {
      label: 'Lock-in Mode',
      enabled: Boolean(activeTask),
      click: () => {
        const win = getWindow();
        if (win) {
          win.show();
          win.focus();
          onTriggerLockIn();
        }
      },
    },
    { type: 'separator' },
    { label: 'Завершить MONOLITH', click: onQuit },
  ]);
  tray.setContextMenu(menu);
}
