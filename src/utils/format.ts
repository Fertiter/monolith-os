import type { UiTheme } from '../types';

export const THEME_OPTIONS: {
  id: UiTheme;
  label: string;
  desc: string;
  bg: string;
  card: string;
  accent: string;
  isLight?: boolean;
}[] = [
  { id: 'obsidian', label: 'OBSIDIAN', desc: 'Графит + Изумруд', bg: '#09090B', card: '#121215', accent: '#10B981' },
  { id: 'oled', label: 'OLED VOID', desc: 'Чистый черный AMOLED', bg: '#000000', card: '#09090B', accent: '#10B981' },
  { id: 'amber', label: 'AMBER OPS', desc: 'Тактический янтарь', bg: '#0B0A08', card: '#15130F', accent: '#F59E0B' },
  { id: 'arctic', label: 'ARCTIC', desc: 'Холодный стальной', bg: '#070B10', card: '#0E141D', accent: '#38BDF8' },
  { id: 'paper', label: 'PAPER LIGHT', desc: 'Контрастный светлый', bg: '#F4F4F2', card: '#FFFFFF', accent: '#059669', isLight: true },
];

export function parseDecimalInput(raw: string): number {
  const cleaned = String(raw ?? '')
    .replace(/\s+/g, '')
    .replace(',', '.')
    .trim();
  if (!cleaned) return NaN;
  return Number(cleaned);
}

export function formatMoney(amount: number, currency = 'BYN'): string {
  const abs = Math.abs(amount);
  const hasDecimals = Math.abs(abs - Math.round(abs)) >= 0.005;
  const formatted = abs
    .toLocaleString('ru-RU', {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    })
    .replace(/\u00A0/g, ' ');
  const suffix = currency ? ` ${currency}` : '';
  return amount < 0 ? `-${formatted}${suffix}` : `${formatted}${suffix}`;
}

export function formatCompactMoney(amount: number, currency = 'BYN'): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const suffix = currency ? ` ${currency}` : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(2)}М${suffix}`;
  }
  if (abs >= 10_000) {
    return `${sign}${(abs / 1_000).toFixed(1)}K${suffix}`;
  }
  return `${sign}${formatMoney(abs, currency)}`;
}

export function formatPct(val: number, digits = 0): string {
  return `${val.toFixed(digits)}%`;
}
