import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import type { SqliteDatabase } from './db/seed';
import {
  applySuggestedSchedule,
  applyWeeklyTemplateToRange,
  clearTasksByDate,
  createDream,
  createHabit,
  createHabitsBatch,
  createSavingsOperation,
  createTask,
  createTransaction,
  createWeeklyTemplateSlots,
  deleteDream,
  deleteHabit,
  deleteSavingsOperation,
  deleteTask,
  deleteTransaction,
  deleteWeeklyTemplateSlot,
  duplicateScheduleDay,
  duplicateScheduleWeek,
  duplicateWeeklyTemplateDay,
  exportDatabaseJson,
  fulfillDream,
  getAiAudits,
  getCheckinByDate,
  getHabits,
  getRecentCheckins,
  getRelapses,
  getSettings,
  getTasksByDate,
  getTransactions,
  getWeeklyTemplate,
  importWeekToTemplate,
  logRelapse,
  logUrgeDefeat,
  openDatabase,
  setPrimaryDream,
  togglePositiveHabit,
  updateDream,
  updateHabit,
  updateSettings,
  updateTask,
  updateWeeklyTemplateSlot,
  upsertDailyCheckin,
} from './db/database';
import { resetCleanDatabase, seedDatabase } from './db/seed';
import {
  buildBehavioralSnapshot,
  getFinanceSummary,
  getHeatmapYears,
  getMonthlyTaskMatrix,
  getPeriodReport,
  getRollingHeatmap,
  getSavingsAndDreamsSummary,
  getScheduleWorkload,
  getVulnerabilityMatrix,
} from './services/analytics';
import {
  aiAutoSchedule,
  askAiAnalyst,
  generateDreamMotivation,
  runCharacterAudit,
  testAiConnection,
} from './services/ai';
import { runStrictModeTick } from './services/scheduler';
import { resetDailyAlertCache } from './services/notifications';
import { createTray, updateTrayTelemetry } from './services/tray';
import {
  discoverTelegramChannels,
  generatePairingQrDataUrl,
  generateSyncSecretKey,
  importPairingPayload,
  syncWithTelegram,
} from './services/telegramSync';

let mainWindow: BrowserWindow | null = null;
let db: SqliteDatabase;
let isQuitting = false;
let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let strictInterval: ReturnType<typeof setInterval> | null = null;
let autoSyncInterval: ReturnType<typeof setInterval> | null = null;
let lastTickDate = '';

function scheduleDebouncedSync() {
  if (!db) return;
  const cfg = getSettings(db);
  if (
    !cfg.sync_auto_enabled ||
    !cfg.sync_tg_bot_token.trim() ||
    !cfg.sync_tg_pc_channel_id.trim() ||
    !cfg.sync_tg_android_channel_id.trim() ||
    !cfg.sync_secret_key.trim()
  ) {
    return;
  }
  if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
  syncDebounceTimer = setTimeout(async () => {
    const res = await syncWithTelegram(db, 'AUTO');
    if (res.pulledCount > 0) {
      updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    }
    mainWindow?.webContents.send('monolith:state-changed');
  }, 4000);
}

app.setAppUserModelId('com.monolith.discipline.os');

function resolveAppIcon(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app.asar', 'build', 'icon.png');
  }
  return path.join(app.getAppPath(), 'build', 'icon.png');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#09090B',
    icon: resolveAppIcon(),
    autoHideMenuBar: true,
    title: 'MONOLITH // ОПЕРАЦИОННАЯ СИСТЕМА ДИСЦИПЛИНЫ',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.maximize();

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && mainWindow) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('close', (e) => {
    if (isQuitting) return;
    const cfg = getSettings(db);
    if (cfg.minimize_to_tray) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle('heatmap:years', (_e, years?: number[]) => getHeatmapYears(db, years));
  ipcMain.handle('heatmap:rolling', (_e, startDate: string) =>
    getRollingHeatmap(db, startDate)
  );
  ipcMain.handle('matrix:monthly', (_e, month: string) => getMonthlyTaskMatrix(db, month));

  ipcMain.handle('tasks:byDate', (_e, date: string) => getTasksByDate(db, date));
  ipcMain.handle('tasks:workload', (_e, mode, anchorDate: string) =>
    getScheduleWorkload(db, mode, anchorDate)
  );
  ipcMain.handle('tasks:create', (_e, input) => {
    const res = createTask(db, input);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('tasks:update', (_e, id: number, patch) => {
    const res = updateTask(db, id, patch);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('tasks:delete', (_e, id: number) => {
    deleteTask(db, id);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
  });
  ipcMain.handle('tasks:clearDate', (_e, date: string) => {
    const res = clearTasksByDate(db, date);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    if (res.deletedCount > 0) scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('tasks:tickStrict', () => {
    const res = runStrictModeTick(db);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    if (res.changed) scheduleDebouncedSync();
    return res;
  });

  ipcMain.handle('schedule:tplList', () => getWeeklyTemplate(db));
  ipcMain.handle('schedule:tplCreate', (_e, input) => {
    const res = createWeeklyTemplateSlots(db, input);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('schedule:tplUpdate', (_e, id: number, patch) => {
    const res = updateWeeklyTemplateSlot(db, id, patch);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('schedule:tplDelete', (_e, id: number) => {
    deleteWeeklyTemplateSlot(db, id);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
  });
  ipcMain.handle('schedule:tplDupDay', (_e, sourceDay: number, targetDays: number[], overwrite?: boolean) => {
    const res = duplicateWeeklyTemplateDay(db, sourceDay, targetDays, overwrite);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('schedule:tplImportWeek', (_e, anchorDate: string, overwrite?: boolean) => {
    const res = importWeekToTemplate(db, anchorDate, overwrite);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('schedule:tplApply', (_e, startDate: string, daysCount?: number, overwriteExisting?: boolean) => {
    const res = applyWeeklyTemplateToRange(db, startDate, daysCount, overwriteExisting);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    if (res.createdCount > 0) scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('schedule:dupWeek', (_e, sourceAnchorDate: string, targetAnchorDate: string, overwrite?: boolean) => {
    const res = duplicateScheduleWeek(db, sourceAnchorDate, targetAnchorDate, overwrite);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    if (res.createdCount > 0 || overwrite) scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('schedule:dupDay', (_e, sourceDate: string, targetDate: string, overwrite?: boolean) => {
    const res = duplicateScheduleDay(db, sourceDate, targetDate, overwrite);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    if (res.createdCount > 0 || overwrite) scheduleDebouncedSync();
    return res;
  });

  ipcMain.handle('habits:list', (_e, date?: string) => getHabits(db, date));
  ipcMain.handle('habits:create', (_e, input) => {
    const res = createHabit(db, input);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('habits:createBatch', (_e, items) => {
    const res = createHabitsBatch(db, items);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('habits:update', (_e, habitId: number, patch) => {
    const res = updateHabit(db, habitId, patch);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('habits:togglePositive', (_e, habitId: number, date: string) => {
    togglePositiveHabit(db, habitId, date);
    scheduleDebouncedSync();
  });
  ipcMain.handle('habits:urgeDefeat', (_e, habitId: number, note?: string) => {
    logUrgeDefeat(db, habitId, note);
    scheduleDebouncedSync();
  });
  ipcMain.handle('habits:logRelapse', (_e, input) => {
    const res = logRelapse(db, input);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('habits:delete', (_e, habitId: number) => {
    deleteHabit(db, habitId);
    scheduleDebouncedSync();
  });
  ipcMain.handle('habits:relapses', (_e, limit?: number) => getRelapses(db, limit));
  ipcMain.handle('habits:vulnerability', () => getVulnerabilityMatrix(db));

  ipcMain.handle('finance:summary', (_e, rangeDays?: number) =>
    getFinanceSummary(db, rangeDays)
  );
  ipcMain.handle('finance:transactions', (_e, filters) => getTransactions(db, filters));
  ipcMain.handle('finance:createTx', (_e, input) => {
    const res = createTransaction(db, input);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('finance:deleteTx', (_e, id: number) => {
    deleteTransaction(db, id);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
  });

  ipcMain.handle('savings:summary', () => getSavingsAndDreamsSummary(db));
  ipcMain.handle('savings:createOp', (_e, input) => {
    const res = createSavingsOperation(db, input);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('savings:deleteOp', (_e, id: number) => {
    deleteSavingsOperation(db, id);
    scheduleDebouncedSync();
  });
  ipcMain.handle('dreams:create', (_e, input) => {
    const res = createDream(db, input);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('dreams:update', (_e, id: number, patch) => {
    const res = updateDream(db, id, patch);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('dreams:setPrimary', (_e, id: number) => {
    setPrimaryDream(db, id);
    scheduleDebouncedSync();
  });
  ipcMain.handle('dreams:fulfill', (_e, id: number) => {
    fulfillDream(db, id);
    scheduleDebouncedSync();
  });
  ipcMain.handle('dreams:delete', (_e, id: number) => {
    deleteDream(db, id);
    scheduleDebouncedSync();
  });
  ipcMain.handle('dreams:motivate', (_e, dreamId?: number) =>
    generateDreamMotivation(db, getSettings(db), dreamId)
  );

  ipcMain.handle('reports:period', (_e, period, anchorDate) =>
    getPeriodReport(db, period, anchorDate)
  );

  ipcMain.handle('settings:get', () => getSettings(db));
  ipcMain.handle('settings:update', (_e, patch) => {
    const updated = updateSettings(db, patch);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    scheduleDebouncedSync();
    return updated;
  });
  ipcMain.handle('settings:testAi', (_e, override) => {
    const base = getSettings(db);
    return testAiConnection({ ...base, ...(override || {}) });
  });
  ipcMain.handle('settings:resetDemo', () => {
    seedDatabase(db, true);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    mainWindow?.webContents.send('monolith:state-changed');
  });
  ipcMain.handle('settings:resetClean', () => {
    resetCleanDatabase(db);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    mainWindow?.webContents.send('monolith:state-changed');
  });
  ipcMain.handle('settings:exportJson', () =>
    exportDatabaseJson(db, path.join(app.getPath('documents'), 'MONOLITH'))
  );

  ipcMain.handle('ai:audits', () => getAiAudits(db));
  ipcMain.handle('ai:snapshot', () => buildBehavioralSnapshot(db));
  ipcMain.handle('ai:runAudit', async (_e, periodType) => {
    const res = await runCharacterAudit(db, getSettings(db), periodType);
    scheduleDebouncedSync();
    return res;
  });
  ipcMain.handle('ai:ask', (_e, question: string) =>
    askAiAnalyst(db, getSettings(db), question)
  );
  ipcMain.handle('ai:autoSchedule', (_e, input: { date: string; rawGoals: string }) =>
    aiAutoSchedule(db, getSettings(db), input.date, input.rawGoals)
  );
  ipcMain.handle('ai:applySchedule', (_e, date: string, items) => {
    const res = applySuggestedSchedule(db, date, items);
    scheduleDebouncedSync();
    return res;
  });

  ipcMain.handle('window:lockIn', (_e, locked: boolean) => {
    if (!mainWindow) return;
    mainWindow.setFullScreen(locked);
  });

  ipcMain.handle('checkins:byDate', (_e, date: string) => getCheckinByDate(db, date));
  ipcMain.handle('checkins:recent', (_e, days?: number) => getRecentCheckins(db, days));
  ipcMain.handle('checkins:upsert', (_e, input) => {
    const res = upsertDailyCheckin(db, input);
    scheduleDebouncedSync();
    return res;
  });

  ipcMain.handle('sync:discoverChannels', (_e, botToken: string) =>
    discoverTelegramChannels(botToken)
  );
  ipcMain.handle('sync:generateKey', () => {
    const key = generateSyncSecretKey();
    updateSettings(db, { sync_secret_key: key, sync_last_remote_file_id: '' });
    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('sync_last_local_hash', '') ON CONFLICT(key) DO UPDATE SET value = ''"
    ).run();
    return key;
  });
  ipcMain.handle('sync:getPairing', () => generatePairingQrDataUrl(db));
  ipcMain.handle('sync:importPairing', (_e, rawPayload: string) => {
    const updated = importPairingPayload(db, rawPayload);
    mainWindow?.webContents.send('monolith:state-changed');
    return updated;
  });
  ipcMain.handle('sync:now', async (_e, reason?: 'MANUAL' | 'AUTO' | 'STARTUP') => {
    const res = await syncWithTelegram(db, reason || 'MANUAL');
    if (res.pulledCount > 0) {
      runStrictModeTick(db);
      updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
      mainWindow?.webContents.send('monolith:state-changed');
    }
    return res;
  });
}

function quitApp() {
  isQuitting = true;
  app.quit();
}

function triggerLockIn() {
  mainWindow?.webContents.send('monolith:trigger-lockin');
}

const overrideDataDir = process.env.MONOLITH_USER_DATA_DIR?.trim();
const gotLock = overrideDataDir ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    db = openDatabase(overrideDataDir || app.getPath('userData'));
    const cfg = getSettings(db);
    const hasSyncConfig =
      cfg.sync_auto_enabled &&
      cfg.sync_tg_bot_token.trim() &&
      cfg.sync_tg_pc_channel_id.trim() &&
      cfg.sync_tg_android_channel_id.trim() &&
      cfg.sync_secret_key.trim();

    if (!hasSyncConfig) {
      runStrictModeTick(db);
    }

    registerIpc();
    createWindow();
    createTray(() => mainWindow, quitApp, triggerLockIn);
    updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);

    if (hasSyncConfig) {
      Promise.race([
        syncWithTelegram(db, 'STARTUP'),
        new Promise<null>((r) => setTimeout(() => r(null), 4500)),
      ]).then(() => {
        runStrictModeTick(db);
        updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
        mainWindow?.webContents.send('monolith:state-changed');
      });
    }

    const initNow = new Date();
    lastTickDate = `${initNow.getFullYear()}-${String(initNow.getMonth() + 1).padStart(2, '0')}-${String(initNow.getDate()).padStart(2, '0')}`;
    strictInterval = setInterval(() => {
      const now = new Date();
      const curDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      if (lastTickDate && curDate !== lastTickDate) {
        lastTickDate = curDate;
        resetDailyAlertCache();
        mainWindow?.webContents.send('monolith:state-changed');
      } else {
        lastTickDate = curDate;
      }
      const { changed } = runStrictModeTick(db);
      if (changed) {
        mainWindow?.webContents.send('monolith:state-changed');
        scheduleDebouncedSync();
      }
      updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
    }, 5000);

    autoSyncInterval = setInterval(async () => {
      const curCfg = getSettings(db);
      if (
        curCfg.sync_auto_enabled &&
        curCfg.sync_tg_bot_token.trim() &&
        curCfg.sync_tg_pc_channel_id.trim() &&
        curCfg.sync_tg_android_channel_id.trim() &&
        curCfg.sync_secret_key.trim()
      ) {
        const res = await syncWithTelegram(db, 'AUTO');
        if (res.pulledCount > 0) {
          runStrictModeTick(db);
          updateTrayTelemetry(db, () => mainWindow, quitApp, triggerLockIn);
        }
        mainWindow?.webContents.send('monolith:state-changed');
      }
    }, 90000);
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    if (syncDebounceTimer) {
      clearTimeout(syncDebounceTimer);
      syncDebounceTimer = null;
    }
    if (strictInterval) {
      clearInterval(strictInterval);
      strictInterval = null;
    }
    if (autoSyncInterval) {
      clearInterval(autoSyncInterval);
      autoSyncInterval = null;
    }
    try {
      db?.close?.();
    } catch {
      // ignore
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) {
      app.quit();
    }
  });
}
