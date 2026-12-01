export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayStr(now = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function formatTimeHHMM(now = new Date()): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function addDaysStr(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return getTodayStr(dt);
}

export function getTimeOfDayFromHour(hour: number): 'Утро' | 'День' | 'Вечер' | 'Ночь' {
  if (hour >= 5 && hour < 12) return 'Утро';
  if (hour >= 12 && hour < 18) return 'День';
  if (hour >= 18 && hour < 23) return 'Вечер';
  return 'Ночь';
}

export function formatCountdownSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${pad2(h)}:${pad2(m)}:${pad2(rem)}`;
  }
  return `${pad2(m)}:${pad2(rem)}`;
}

export function formatCleanDuration(sinceIso: string | null, nowMs = Date.now()): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
  label: string;
} {
  if (!sinceIso) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalSeconds: 0, label: '00Д 00Ч 00М 00С' };
  }
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(sinceIso).getTime()) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return {
    days,
    hours,
    minutes,
    seconds,
    totalSeconds: diffSec,
    label: `${pad2(days)}Д ${pad2(hours)}Ч ${pad2(minutes)}М ${pad2(seconds)}С`,
  };
}

export const MONTHS_RU = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
];

export const MONTHS_RU_FULL = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export const DAYS_MON_SUN = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'];

export function getMonDow(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return (dt.getDay() + 6) % 7;
}

export function getMondayOfWeekStr(dateStr: string): string {
  return addDaysStr(dateStr, -getMonDow(dateStr));
}
