/**
 * Decimal-safe money helpers.
 * Amounts are stored as INTEGER minor units (e.g. centavos) in SQLite, never as floats.
 * Parsing/rounding uses decimal.js so "0.1 + 0.2" style float errors never reach storage.
 */
import { Decimal } from 'decimal.js';

export const CURRENCIES = [
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', decimals: 2 },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', decimals: 2 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', decimals: 2 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', decimals: 2 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', decimals: 0 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', decimals: 2 },
] as const;

export function currencyDecimals(code: string): number {
  return CURRENCIES.find((c) => c.code === code)?.decimals ?? 2;
}

/** Parse a user-typed amount ("1,234.50", "₱ 99") into minor units. Returns null when invalid. */
export function parseToMinor(input: string | number | null | undefined, currency = 'PHP'): number | null {
  if (input === null || input === undefined) return null;
  const cleaned = String(input).replace(/[^0-9.\-]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  if ((cleaned.match(/\./g) ?? []).length > 1) return null;
  try {
    const d = new Decimal(cleaned);
    if (!d.isFinite()) return null;
    const scale = new Decimal(10).pow(currencyDecimals(currency));
    return d.times(scale).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  } catch {
    return null;
  }
}

/** Minor units → plain decimal string for inputs ("1234.50"). */
export function minorToInput(minor: number | null | undefined, currency = 'PHP'): string {
  if (minor === null || minor === undefined) return '';
  const dec = currencyDecimals(currency);
  return new Decimal(minor).dividedBy(new Decimal(10).pow(dec)).toFixed(dec);
}

export function formatMoney(
  minor: number | null | undefined,
  currency = 'PHP',
  opts: { sign?: boolean; compact?: boolean; hidden?: boolean; locale?: string } = {},
): string {
  if (opts.hidden) return '••••••';
  const value = minor ?? 0;
  const dec = currencyDecimals(currency);
  const major = new Decimal(value).dividedBy(new Decimal(10).pow(dec));
  const abs = major.abs();
  const sym = CURRENCIES.find((c) => c.code === currency)?.symbol ?? currency + ' ';
  let body: string;
  if (opts.compact && abs.greaterThanOrEqualTo(10000)) {
    const units: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    const [div, suf] = units.find(([d]) => abs.greaterThanOrEqualTo(d))!;
    body = abs.dividedBy(div).toDecimalPlaces(1).toString() + suf;
  } else {
    body = groupThousands(abs.toFixed(dec));
  }
  const neg = major.isNegative() && !major.isZero();
  const prefix = neg ? '-' : opts.sign && major.greaterThan(0) ? '+' : '';
  return `${prefix}${sym}${body}`;
}

function groupThousands(fixed: string): string {
  const [int, frac] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac !== undefined ? `${grouped}.${frac}` : grouped;
}

export const sumMinor = (values: (number | null | undefined)[]) => values.reduce<number>((a, b) => a + (b ?? 0), 0);

/** Percentage (0-100, 1 decimal) of part/whole, safe for zero. */
export function percent(part: number, whole: number): number {
  if (!whole) return 0;
  return new Decimal(part).dividedBy(whole).times(100).toDecimalPlaces(1).toNumber();
}

/** Divide minor units evenly, rounding UP so the target is actually reached. */
export function divideCeil(minor: number, parts: number): number {
  if (parts <= 0) return minor;
  return new Decimal(minor).dividedBy(parts).ceil().toNumber();
}

/** Savings rate = (income - expenses) / income, in percent. */
export function savingsRate(incomeMinor: number, expenseMinor: number): number {
  if (incomeMinor <= 0) return 0;
  return percent(incomeMinor - expenseMinor, incomeMinor);
}
