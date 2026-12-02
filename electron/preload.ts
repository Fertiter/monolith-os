import { contextBridge, ipcRenderer } from 'electron';
import type { MonolithApi } from './types';

const api: MonolithApi = {
  getHeatmapYears: (years) => ipcRenderer.invoke('heatmap:years', years),
  getRollingHeatmap: (startDate) => ipcRenderer.invoke('heatmap:rolling', startDate),
  getMonthlyTaskMatrix: (month) => ipcRenderer.invoke('matrix:monthly', month),

  getTasksByDate: (date) => ipcRenderer.invoke('tasks:byDate', date),
  getScheduleWorkload: (mode, anchorDate) =>
    ipcRenderer.invoke('tasks:workload', mode, anchorDate),
  createTask: (input) => ipcRenderer.invoke('tasks:create', input),
  updateTask: (id, patch) => ipcRenderer.invoke('tasks:update', id, patch),
  deleteTask: (id) => ipcRenderer.invoke('tasks:delete', id),
  clearTasksByDate: (date) => ipcRenderer.invoke('tasks:clearDate', date),
  tickStrictMode: () => ipcRenderer.invoke('tasks:tickStrict'),
  getWeeklyTemplate: () => ipcRenderer.invoke('schedule:tplList'),
  createWeeklyTemplateSlots: (input) => ipcRenderer.invoke('schedule:tplCreate', input),
  updateWeeklyTemplateSlot: (id, patch) => ipcRenderer.invoke('schedule:tplUpdate', id, patch),
  deleteWeeklyTemplateSlot: (id) => ipcRenderer.invoke('schedule:tplDelete', id),
  duplicateWeeklyTemplateDay: (sourceDay, targetDays, overwrite) =>
    ipcRenderer.invoke('schedule:tplDupDay', sourceDay, targetDays, overwrite),
  importWeekToTemplate: (anchorDate, overwrite) =>
    ipcRenderer.invoke('schedule:tplImportWeek', anchorDate, overwrite),
  applyWeeklyTemplateToRange: (startDate, daysCount, overwriteExisting) =>
    ipcRenderer.invoke('schedule:tplApply', startDate, daysCount, overwriteExisting),
  duplicateScheduleWeek: (sourceAnchorDate, targetAnchorDate, overwrite) =>
    ipcRenderer.invoke('schedule:dupWeek', sourceAnchorDate, targetAnchorDate, overwrite),
  duplicateScheduleDay: (sourceDate, targetDate, overwrite) =>
    ipcRenderer.invoke('schedule:dupDay', sourceDate, targetDate, overwrite),

  getHabits: (date) => ipcRenderer.invoke('habits:list', date),
  createHabit: (input) => ipcRenderer.invoke('habits:create', input),
  createHabitsBatch: (items) => ipcRenderer.invoke('habits:createBatch', items),
  updateHabit: (habitId, patch) => ipcRenderer.invoke('habits:update', habitId, patch),
  togglePositiveHabit: (habitId, date) =>
    ipcRenderer.invoke('habits:togglePositive', habitId, date),
  logUrgeDefeat: (habitId, note) => ipcRenderer.invoke('habits:urgeDefeat', habitId, note),
  logRelapse: (input) => ipcRenderer.invoke('habits:logRelapse', input),
  deleteHabit: (habitId) => ipcRenderer.invoke('habits:delete', habitId),
  getRelapses: (limit) => ipcRenderer.invoke('habits:relapses', limit),
  getVulnerabilityMatrix: () => ipcRenderer.invoke('habits:vulnerability'),

  getFinanceSummary: (rangeDays) => ipcRenderer.invoke('finance:summary', rangeDays),
  getTransactions: (filters) => ipcRenderer.invoke('finance:transactions', filters),
  createTransaction: (input) => ipcRenderer.invoke('finance:createTx', input),
  deleteTransaction: (id) => ipcRenderer.invoke('finance:deleteTx', id),

  getSavingsAndDreams: () => ipcRenderer.invoke('savings:summary'),
  createSavingsOperation: (input) => ipcRenderer.invoke('savings:createOp', input),
  deleteSavingsOperation: (id) => ipcRenderer.invoke('savings:deleteOp', id),
  createDream: (input) => ipcRenderer.invoke('dreams:create', input),
  updateDream: (id, patch) => ipcRenderer.invoke('dreams:update', id, patch),
  setPrimaryDream: (id) => ipcRenderer.invoke('dreams:setPrimary', id),
  fulfillDream: (id) => ipcRenderer.invoke('dreams:fulfill', id),
  deleteDream: (id) => ipcRenderer.invoke('dreams:delete', id),
  generateDreamMotivation: (dreamId) => ipcRenderer.invoke('dreams:motivate', dreamId),

  getPeriodReport: (period, anchorDate) =>
    ipcRenderer.invoke('reports:period', period, anchorDate),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  testAiConnection: (override) => ipcRenderer.invoke('settings:testAi', override),
  resetDemoData: () => ipcRenderer.invoke('settings:resetDemo'),
  resetCleanProfile: () => ipcRenderer.invoke('settings:resetClean'),
  exportDatabaseJson: () => ipcRenderer.invoke('settings:exportJson'),

  getAiAudits: () => ipcRenderer.invoke('ai:audits'),
  getBehavioralSnapshot: () => ipcRenderer.invoke('ai:snapshot'),
  runAiAudit: (periodType) => ipcRenderer.invoke('ai:runAudit', periodType),
  askAiAnalyst: (question) => ipcRenderer.invoke('ai:ask', question),
  aiAutoSchedule: (input) => ipcRenderer.invoke('ai:autoSchedule', input),
  applySuggestedSchedule: (date, items) =>
    ipcRenderer.invoke('ai:applySchedule', date, items),

  toggleFullscreenLockIn: (locked) => ipcRenderer.invoke('window:lockIn', locked),
  onStateChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('monolith:state-changed', listener);
    return () => ipcRenderer.removeListener('monolith:state-changed', listener);
  },
  onQuickLockInTrigger: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('monolith:trigger-lockin', listener);
    return () => ipcRenderer.removeListener('monolith:trigger-lockin', listener);
  },

  getCheckinByDate: (date) => ipcRenderer.invoke('checkins:byDate', date),
  getRecentCheckins: (days) => ipcRenderer.invoke('checkins:recent', days),
  upsertDailyCheckin: (input) => ipcRenderer.invoke('checkins:upsert', input),

  syncDiscoverChannels: (botToken) => ipcRenderer.invoke('sync:discoverChannels', botToken),
  syncGenerateKey: () => ipcRenderer.invoke('sync:generateKey'),
  syncGetPairingPayload: () => ipcRenderer.invoke('sync:getPairing'),
  syncImportPairingPayload: (rawPayload) => ipcRenderer.invoke('sync:importPairing', rawPayload),
  syncNow: (reason) => ipcRenderer.invoke('sync:now', reason),
};

contextBridge.exposeInMainWorld('monolith', api);
