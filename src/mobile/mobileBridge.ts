import initSqlJs, { type SqlJsDatabase } from 'sql.js';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { AppSettings, MonolithApi } from '../../electron/types';
import { SCHEMA_SQL } from '../../electron/db/schema';
import {
  initializeCleanDatabase,
  resetCleanDatabase,
  seedDatabase,
  type SqliteDatabase,
} from '../../electron/db/seed';
import { ensureSyncSchema } from '../../electron/db/syncSchema';
import {
  applySuggestedSchedule,
  applyWeeklyTemplateToRange,
  buildDatabaseExportPayload,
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
  setPrimaryDream,
  togglePositiveHabit,
  updateDream,
  updateHabit,
  updateSettings,
  updateTask,
  updateWeeklyTemplateSlot,
  upsertDailyCheckin,
} from '../../electron/db/coreOps';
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
} from '../../electron/services/analytics';
import {
  aiAutoSchedule,
  askAiAnalyst,
  generateDreamMotivation,
  runCharacterAudit,
  setAiNativeHttp,
  testAiConnection,
} from '../../electron/services/ai';
import { runStrictModeTick } from '../../electron/services/scheduler';
import {
  discoverTelegramChannels,
  generatePairingQrDataUrl,
  generateSyncSecretKey,
  importPairingPayload,
  setTelegramNativeHttp,
  syncWithTelegram,
} from '../../electron/services/telegramSync';

const NATIVE_DB_FILE = 'monolith-sqlite.bin';
const NATIVE_DB_TMP = 'monolith-sqlite.tmp.bin';
const NATIVE_DB_BAK = 'monolith-sqlite.bak.bin';
const IDB_NAME = 'monolith-os-db';
const IDB_STORE = 'sqlite';
const IDB_KEY = 'main';
const IDB_BAK_KEY = 'main_bak';
const MAX_STMT_CACHE = 40;

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin);
}

function base64ToUint8(b64: string): Uint8Array {
  const clean = b64.includes(',') ? b64.split(',').pop() || '' : b64;
  const bin = atob(clean.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbLoadBytes(key = IDB_KEY): Promise<Uint8Array | null> {
  const idb = await openIdb();
  try {
    return await new Promise<Uint8Array | null>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Uint8Array) resolve(val);
        else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
        else resolve(null);
      };
      req.onerror = () => reject(req.error);
    });
  } finally {
    idb.close();
  }
}

async function idbSaveBytes(bytes: Uint8Array): Promise<void> {
  const idb = await openIdb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const getPrev = store.get(IDB_KEY);
      getPrev.onsuccess = () => {
        if (getPrev.result) {
          store.put(getPrev.result, IDB_BAK_KEY);
        }
        store.put(bytes, IDB_KEY);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    idb.close();
  }
}

async function readNativeDbCandidate(path: string): Promise<Uint8Array | null> {
  try {
    const res = await Filesystem.readFile({
      path,
      directory: Directory.Data,
    });
    if (typeof res.data === 'string' && res.data.length > 0) {
      return base64ToUint8(res.data);
    }
  } catch {
    // Missing or unreadable candidate
  }
  return null;
}

async function openValidatedSqlJsDb(
  SQL: Awaited<ReturnType<typeof initSqlJs>>
): Promise<{ rawDb: SqlJsDatabase; hadPersisted: boolean }> {
  const candidates: Array<{ label: string; bytes: Uint8Array | null }> = [];

  if (Capacitor.isNativePlatform()) {
    candidates.push(
      { label: 'native-main', bytes: await readNativeDbCandidate(NATIVE_DB_FILE) },
      { label: 'native-bak', bytes: await readNativeDbCandidate(NATIVE_DB_BAK) },
      { label: 'native-tmp', bytes: await readNativeDbCandidate(NATIVE_DB_TMP) }
    );
  }
  try {
    candidates.push(
      { label: 'idb-main', bytes: await idbLoadBytes(IDB_KEY) },
      { label: 'idb-bak', bytes: await idbLoadBytes(IDB_BAK_KEY) }
    );
  } catch {
    // IndexedDB blocked or unavailable
  }

  let sawNonEmptyBytes = false;
  let lastError: unknown = null;

  for (const cand of candidates) {
    if (!cand.bytes || cand.bytes.byteLength === 0) continue;
    sawNonEmptyBytes = true;
    try {
      const testDb = new SQL.Database(cand.bytes);
      testDb.exec('PRAGMA schema_version;');
      return { rawDb: testDb, hadPersisted: true };
    } catch (err) {
      lastError = err;
    }
  }

  if (sawNonEmptyBytes && lastError) {
    throw new Error(
      `Файл базы данных поврежден и не прошел проверку (${
        lastError instanceof Error ? lastError.message : String(lastError)
      })`
    );
  }

  return { rawDb: new SQL.Database(), hadPersisted: false };
}

async function savePersistedBytes(bytes: Uint8Array): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const b64 = uint8ToBase64(bytes);
    await Filesystem.writeFile({
      path: NATIVE_DB_TMP,
      data: b64,
      directory: Directory.Data,
      recursive: true,
    });
    try {
      await Filesystem.copy({
        from: NATIVE_DB_FILE,
        to: NATIVE_DB_BAK,
        directory: Directory.Data,
        toDirectory: Directory.Data,
      });
    } catch {
      // Main file may not exist on first save or overwrite succeeds directly
    }
    try {
      await Filesystem.deleteFile({ path: NATIVE_DB_FILE, directory: Directory.Data });
    } catch {
      // Ignore missing destination before rename
    }
    await Filesystem.rename({
      from: NATIVE_DB_TMP,
      to: NATIVE_DB_FILE,
      directory: Directory.Data,
      toDirectory: Directory.Data,
    });
    return;
  }
  await idbSaveBytes(bytes);
}

function wrapSqlJsDatabase(rawDb: SqlJsDatabase): SqliteDatabase {
  const norm = (params: any[]) =>
    params.map((p) => (p === undefined ? null : p));

  const stmtCache = new Map<
    string,
    { stmt: ReturnType<SqlJsDatabase['prepare']>; inUse: boolean }
  >();

  const acquireStmt = (sql: string) => {
    const cached = stmtCache.get(sql);
    if (cached && !cached.inUse) {
      stmtCache.delete(sql);
      stmtCache.set(sql, cached);
      cached.inUse = true;
      return {
        stmt: cached.stmt,
        release: () => {
          try {
            cached.stmt.reset();
          } catch {
            // ignore
          }
          cached.inUse = false;
        },
      };
    }

    const freshStmt = rawDb.prepare(sql);
    if (!cached) {
      if (stmtCache.size >= MAX_STMT_CACHE) {
        for (const [oldSql, entry] of stmtCache.entries()) {
          if (!entry.inUse) {
            try {
              entry.stmt.free();
            } catch {
              // ignore
            }
            stmtCache.delete(oldSql);
            break;
          }
        }
      }
      const entry = { stmt: freshStmt, inUse: true };
      stmtCache.set(sql, entry);
      return {
        stmt: freshStmt,
        release: () => {
          try {
            freshStmt.reset();
          } catch {
            // ignore
          }
          entry.inUse = false;
        },
      };
    }

    // Re-entrant query with identical SQL: dispose temporary handle immediately
    return {
      stmt: freshStmt,
      release: () => {
        try {
          freshStmt.free();
        } catch {
          // ignore
        }
      },
    };
  };

  return {
    exec: (sql: string) => {
      rawDb.exec(sql);
    },
    prepare: (sql: string) => {
      const isInsert = /^\s*INSERT\b/i.test(sql);
      return {
        run: (...params: any[]) => {
          const { stmt, release } = acquireStmt(sql);
          try {
            stmt.reset();
            const args = norm(params);
            if (args.length > 0) stmt.bind(args);
            while (stmt.step()) {
              // Drain
            }
            const changes = rawDb.getRowsModified();
            let lastInsertRowid = 0;
            if (isInsert) {
              const r = rawDb.exec('SELECT last_insert_rowid()');
              lastInsertRowid = Number(r[0]?.values?.[0]?.[0] ?? 0);
            }
            return { lastInsertRowid, changes };
          } finally {
            release();
          }
        },
        get: (...params: any[]) => {
          const { stmt, release } = acquireStmt(sql);
          try {
            stmt.reset();
            const args = norm(params);
            if (args.length > 0) stmt.bind(args);
            const hasRow = stmt.step();
            return hasRow ? stmt.getAsObject() : undefined;
          } finally {
            release();
          }
        },
        all: (...params: any[]) => {
          const { stmt, release } = acquireStmt(sql);
          try {
            stmt.reset();
            const args = norm(params);
            if (args.length > 0) stmt.bind(args);
            const rows: any[] = [];
            while (stmt.step()) {
              rows.push(stmt.getAsObject());
            }
            return rows;
          } finally {
            release();
          }
        },
      };
    },
    close: () => {
      for (const entry of stmtCache.values()) {
        try {
          entry.stmt.free();
        } catch {
          // ignore
        }
      }
      stmtCache.clear();
      rawDb.close();
    },
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export async function initializeMobileBridge(): Promise<MonolithApi> {
  if (Capacitor.isNativePlatform()) {
    setTelegramNativeHttp(CapacitorHttp);
    setAiNativeHttp(CapacitorHttp);
  }

  const SQL = await initSqlJs({
    locateFile: () => './wasm/sql-wasm-browser.wasm',
  });

  const { rawDb, hadPersisted } = await openValidatedSqlJsDb(SQL);
  const db = wrapSqlJsDatabase(rawDb);

  db.exec(SCHEMA_SQL);
  initializeCleanDatabase(db);
  ensureSyncSchema(db, 'ANDROID');

  // Ensure role on mobile runtime is ANDROID on fresh profile
  const curSettings = getSettings(db);
  if (curSettings.sync_role !== 'ANDROID' && !hadPersisted) {
    updateSettings(db, { sync_role: 'ANDROID' });
  }

  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  let persistChain: Promise<void> = Promise.resolve();
  let syncTimer: ReturnType<typeof setTimeout> | null = null;

  const flushPersist = () => {
    const snapshotBytes = rawDb.export();
    persistChain = persistChain
      .then(() => savePersistedBytes(snapshotBytes))
      .catch(() => {
        // Ignore transient write errors
      });
    return persistChain;
  };

  const schedulePersist = () => {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      void flushPersist();
    }, 120);
  };

  const stateListeners = new Set<() => void>();
  const lockInListeners = new Set<() => void>();

  const emitStateChanged = () => {
    for (const cb of stateListeners) {
      try {
        cb();
      } catch {
        // Ignore subscriber error
      }
    }
  };

  const canAutoSync = () => {
    const cfg = getSettings(db);
    return (
      cfg.sync_auto_enabled &&
      cfg.sync_tg_bot_token.trim().length > 0 &&
      cfg.sync_tg_pc_channel_id.trim().length > 0 &&
      cfg.sync_tg_android_channel_id.trim().length > 0 &&
      cfg.sync_secret_key.trim().length > 0 &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    );
  };

  const runSyncAndNotify = async (reason: 'MANUAL' | 'AUTO' | 'STARTUP') => {
    const result = await syncWithTelegram(db, reason);
    await flushPersist();
    if (result.pulledCount > 0) {
      runStrictModeTick(db);
      schedulePersist();
    }
    emitStateChanged();
    return result;
  };

  const scheduleDebouncedSync = () => {
    schedulePersist();
    if (!canAutoSync()) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      void runSyncAndNotify('AUTO');
    }, 4000);
  };

  // Run initial strict tick synchronously against local state so UI boots offline immediately
  runStrictModeTick(db);
  await flushPersist();

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void flushPersist();
      } else if (document.visibilityState === 'visible' && canAutoSync()) {
        void runSyncAndNotify('AUTO');
      }
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      void flushPersist();
    });
    window.addEventListener('online', () => {
      if (canAutoSync()) {
        void runSyncAndNotify('AUTO');
      }
    });
  }

  // Track midnight rollover & background strict tick (every 15s) and Telegram auto-sync (every 90s)
  const fmtLocalDate = (d: Date) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  let lastMobileDate = fmtLocalDate(new Date());

  setInterval(() => {
    const todayNow = fmtLocalDate(new Date());
    const dateRolled = todayNow !== lastMobileDate;
    lastMobileDate = todayNow;
    const res = runStrictModeTick(db);
    if (res.changed || dateRolled) {
      if (res.changed) scheduleDebouncedSync();
      emitStateChanged();
    }
  }, 15000);

  setInterval(() => {
    if (canAutoSync()) {
      void runSyncAndNotify('AUTO');
    }
  }, 90000);

  // Fire non-blocking startup pull in background
  setTimeout(() => {
    if (canAutoSync()) {
      void runSyncAndNotify('STARTUP');
    }
  }, 600);

  const api: MonolithApi = {
    getHeatmapYears: async (years) => getHeatmapYears(db, years),
    getRollingHeatmap: async (startDate) => getRollingHeatmap(db, startDate),
    getMonthlyTaskMatrix: async (month) => getMonthlyTaskMatrix(db, month),

    getTasksByDate: async (date) => getTasksByDate(db, date),
    getScheduleWorkload: async (mode, anchorDate) =>
      getScheduleWorkload(db, mode, anchorDate),
    createTask: async (input) => {
      const res = createTask(db, input);
      scheduleDebouncedSync();
      return res;
    },
    updateTask: async (id, patch) => {
      const res = updateTask(db, id, patch);
      scheduleDebouncedSync();
      return res;
    },
    deleteTask: async (id) => {
      deleteTask(db, id);
      scheduleDebouncedSync();
    },
    clearTasksByDate: async (date) => {
      const res = clearTasksByDate(db, date);
      if (res.deletedCount > 0) scheduleDebouncedSync();
      return res;
    },
    tickStrictMode: async () => {
      const res = runStrictModeTick(db);
      if (res.changed) scheduleDebouncedSync();
      return res;
    },
    getWeeklyTemplate: async () => getWeeklyTemplate(db),
    createWeeklyTemplateSlots: async (input) => {
      const res = createWeeklyTemplateSlots(db, input);
      scheduleDebouncedSync();
      return res;
    },
    updateWeeklyTemplateSlot: async (id, patch) => {
      const res = updateWeeklyTemplateSlot(db, id, patch);
      scheduleDebouncedSync();
      return res;
    },
    deleteWeeklyTemplateSlot: async (id) => {
      deleteWeeklyTemplateSlot(db, id);
      scheduleDebouncedSync();
    },
    duplicateWeeklyTemplateDay: async (sourceDay, targetDays, overwrite) => {
      const res = duplicateWeeklyTemplateDay(db, sourceDay, targetDays, overwrite);
      scheduleDebouncedSync();
      return res;
    },
    importWeekToTemplate: async (anchorDate, overwrite) => {
      const res = importWeekToTemplate(db, anchorDate, overwrite);
      scheduleDebouncedSync();
      return res;
    },
    applyWeeklyTemplateToRange: async (startDate, daysCount, overwriteExisting) => {
      const res = applyWeeklyTemplateToRange(db, startDate, daysCount, overwriteExisting);
      if (res.createdCount > 0) scheduleDebouncedSync();
      return res;
    },
    duplicateScheduleWeek: async (sourceAnchorDate, targetAnchorDate, overwrite) => {
      const res = duplicateScheduleWeek(db, sourceAnchorDate, targetAnchorDate, overwrite);
      if (res.createdCount > 0 || overwrite) scheduleDebouncedSync();
      return res;
    },
    duplicateScheduleDay: async (sourceDate, targetDate, overwrite) => {
      const res = duplicateScheduleDay(db, sourceDate, targetDate, overwrite);
      if (res.createdCount > 0 || overwrite) scheduleDebouncedSync();
      return res;
    },

    getHabits: async (date) => getHabits(db, date),
    createHabit: async (input) => {
      const res = createHabit(db, input);
      scheduleDebouncedSync();
      return res;
    },
    createHabitsBatch: async (items) => {
      const res = createHabitsBatch(db, items);
      scheduleDebouncedSync();
      return res;
    },
    updateHabit: async (habitId, patch) => {
      const res = updateHabit(db, habitId, patch);
      scheduleDebouncedSync();
      return res;
    },
    togglePositiveHabit: async (habitId, date) => {
      togglePositiveHabit(db, habitId, date);
      scheduleDebouncedSync();
    },
    logUrgeDefeat: async (habitId, note) => {
      logUrgeDefeat(db, habitId, note);
      scheduleDebouncedSync();
    },
    logRelapse: async (input) => {
      const res = logRelapse(db, input);
      scheduleDebouncedSync();
      return res;
    },
    deleteHabit: async (habitId) => {
      deleteHabit(db, habitId);
      scheduleDebouncedSync();
    },
    getRelapses: async (limit) => getRelapses(db, limit),
    getVulnerabilityMatrix: async () => getVulnerabilityMatrix(db),

    getFinanceSummary: async (rangeDays) => getFinanceSummary(db, rangeDays),
    getTransactions: async (filters) => getTransactions(db, filters),
    createTransaction: async (input) => {
      const res = createTransaction(db, input);
      scheduleDebouncedSync();
      return res;
    },
    deleteTransaction: async (id) => {
      deleteTransaction(db, id);
      scheduleDebouncedSync();
    },

    getSavingsAndDreams: async () => getSavingsAndDreamsSummary(db),
    createSavingsOperation: async (input) => {
      const res = createSavingsOperation(db, input);
      scheduleDebouncedSync();
      return res;
    },
    deleteSavingsOperation: async (id) => {
      deleteSavingsOperation(db, id);
      scheduleDebouncedSync();
    },
    createDream: async (input) => {
      const res = createDream(db, input);
      scheduleDebouncedSync();
      return res;
    },
    updateDream: async (id, patch) => {
      const res = updateDream(db, id, patch);
      scheduleDebouncedSync();
      return res;
    },
    setPrimaryDream: async (id) => {
      setPrimaryDream(db, id);
      scheduleDebouncedSync();
    },
    fulfillDream: async (id) => {
      fulfillDream(db, id);
      scheduleDebouncedSync();
    },
    deleteDream: async (id) => {
      deleteDream(db, id);
      scheduleDebouncedSync();
    },
    generateDreamMotivation: async (dreamId) =>
      generateDreamMotivation(db, getSettings(db), dreamId),

    getPeriodReport: async (period, anchorDate) =>
      getPeriodReport(db, period, anchorDate),

    getSettings: async () => getSettings(db),
    updateSettings: async (patch: Partial<AppSettings>) => {
      const updated = updateSettings(db, patch);
      scheduleDebouncedSync();
      return updated;
    },
    testAiConnection: async (override) => {
      const base = getSettings(db);
      return testAiConnection({ ...base, ...(override || {}) });
    },
    resetDemoData: async () => {
      seedDatabase(db, true, 'ANDROID');
      await flushPersist();
      emitStateChanged();
    },
    resetCleanProfile: async () => {
      resetCleanDatabase(db);
      updateSettings(db, { sync_role: 'ANDROID' });
      await flushPersist();
      emitStateChanged();
    },
    exportDatabaseJson: async () => {
      const now = new Date();
      const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(
        now.getDate()
      )}-${pad2(now.getHours())}${pad2(now.getMinutes())}`;
      const fileName = `monolith-backup-${stamp}.json`;
      const payload = JSON.stringify(buildDatabaseExportPayload(db), null, 2);

      if (Capacitor.isNativePlatform()) {
        try {
          await Filesystem.writeFile({
            path: fileName,
            data: payload,
            directory: Directory.Cache,
            encoding: Encoding.UTF8,
            recursive: true,
          });
          const uriRes = await Filesystem.getUri({
            path: fileName,
            directory: Directory.Cache,
          });
          await Share.share({
            title: 'MONOLITH Backup',
            text: `Резервная копия MONOLITH (${stamp})`,
            url: uriRes.uri,
            dialogTitle: 'Сохранить или отправить бэкап MONOLITH',
          });
          return { path: `Экспорт (${fileName})` };
        } catch {
          try {
            const wr = await Filesystem.writeFile({
              path: `MONOLITH/${fileName}`,
              data: payload,
              directory: Directory.Documents,
              encoding: Encoding.UTF8,
              recursive: true,
            });
            return { path: wr.uri || `Documents/MONOLITH/${fileName}` };
          } catch {
            const wr = await Filesystem.writeFile({
              path: fileName,
              data: payload,
              directory: Directory.Data,
              encoding: Encoding.UTF8,
              recursive: true,
            });
            return { path: wr.uri || fileName };
          }
        }
      }

      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { path: fileName };
    },

    getAiAudits: async () => getAiAudits(db),
    getBehavioralSnapshot: async () => buildBehavioralSnapshot(db),
    runAiAudit: async (periodType) => {
      const res = await runCharacterAudit(db, getSettings(db), periodType);
      scheduleDebouncedSync();
      return res;
    },
    askAiAnalyst: async (question) =>
      askAiAnalyst(db, getSettings(db), question),
    aiAutoSchedule: async (input) =>
      aiAutoSchedule(db, getSettings(db), input.date, input.rawGoals),
    applySuggestedSchedule: async (date, items) => {
      const res = applySuggestedSchedule(db, date, items);
      scheduleDebouncedSync();
      return res;
    },

    toggleFullscreenLockIn: async (locked) => {
      try {
        if (locked && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        } else if (!locked && document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore fullscreen permission error in WebView
      }
    },
    onStateChanged: (callback) => {
      stateListeners.add(callback);
      return () => {
        stateListeners.delete(callback);
      };
    },
    onQuickLockInTrigger: (callback) => {
      lockInListeners.add(callback);
      return () => {
        lockInListeners.delete(callback);
      };
    },

    getCheckinByDate: async (date) => getCheckinByDate(db, date),
    getRecentCheckins: async (days) => getRecentCheckins(db, days),
    upsertDailyCheckin: async (input) => {
      const res = upsertDailyCheckin(db, input);
      scheduleDebouncedSync();
      emitStateChanged();
      return res;
    },

    syncDiscoverChannels: async (botToken) => discoverTelegramChannels(botToken),
    syncGenerateKey: async () => {
      const key = generateSyncSecretKey();
      updateSettings(db, { sync_secret_key: key, sync_last_remote_file_id: '' });
      db.prepare(
        "INSERT INTO settings (key, value) VALUES ('sync_last_local_hash', '') ON CONFLICT(key) DO UPDATE SET value = ''"
      ).run();
      schedulePersist();
      return key;
    },
    syncGetPairingPayload: async () => generatePairingQrDataUrl(db),
    syncImportPairingPayload: async (rawPayload) => {
      const res = importPairingPayload(db, rawPayload);
      await flushPersist();
      emitStateChanged();
      return res;
    },
    syncNow: async (reason = 'MANUAL') => runSyncAndNotify(reason),
  };

  return api;
}
