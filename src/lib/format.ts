/** Formatting bound to the owner's settings (currency, date/time format, privacy). */
import { getSettings, useSettings } from '@/stores/settings';
import { formatDateWith, formatTimeWith } from './dates';
import { formatMoney } from './money';

export function money(minor: number | null | undefined, opts: { sign?: boolean; compact?: boolean; currency?: string; ignorePrivacy?: boolean } = {}) {
  const s = getSettings();
  return formatMoney(minor, opts.currency ?? s.currency, { ...opts, hidden: s.hideBalances && !opts.ignorePrivacy });
}

export const date = (iso: string | null | undefined) => formatDateWith(iso, getSettings().dateFormat);
export const shortDate = (iso: string | null | undefined) => {
  const f = getSettings().dateFormat;
  return formatDateWith(iso, f === 'MMM d, yyyy' ? 'MMM d' : f === 'yyyy-MM-dd' ? 'MM-dd' : f.replace(/\/yyyy|yyyy\//, ''));
};
export const time = (hhmm: string | null | undefined) => formatTimeWith(hhmm, getSettings().timeFormat === '24h');
export const dateTime = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  const hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${date(iso)} · ${time(hh)}`;
};

/** Subscribe a component to format-affecting settings so it re-renders on change. */
export function useFormatDeps() {
  useSettings((s) => s.currency);
  useSettings((s) => s.dateFormat);
  useSettings((s) => s.timeFormat);
  useSettings((s) => s.hideBalances);
}
