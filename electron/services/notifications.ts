import type { Notification as NotificationClass } from 'electron';

const sentAlerts = new Set<string>();

function getElectronNotification(): typeof NotificationClass | null {
  if (typeof process === 'undefined' || !process.versions?.electron) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require('electron');
    return electron?.Notification || null;
  } catch {
    return null;
  }
}

export function sendWindowsToast(
  dedupeKey: string,
  title: string,
  body: string,
  enabled: boolean
): void {
  if (!enabled) return;
  if (sentAlerts.has(dedupeKey)) return;
  const Notif = getElectronNotification();
  if (!Notif || !Notif.isSupported()) return;

  sentAlerts.add(dedupeKey);
  try {
    const n = new Notif({
      title,
      body,
      silent: false,
    });
    n.show();
  } catch {
    // Ignore notification delivery issues on unsupported headless sessions
  }
}

export function resetDailyAlertCache(): void {
  sentAlerts.clear();
}
