import { currencyDecimals, divideCeil, formatMoney, minorToInput, parseToMinor, percent, savingsRate, sumMinor } from '@/lib/money';

describe('money (decimal-safe, minor units)', () => {
  test('parses user input into centavos without float error', () => {
    expect(parseToMinor('0.1')! + parseToMinor('0.2')!).toBe(30);
    expect(parseToMinor('1,234.56')).toBe(123456);
    expect(parseToMinor('₱ 99.995')).toBe(10000); // half-up
    expect(parseToMinor('43865')).toBe(4386500);
    expect(parseToMinor('-628.71')).toBe(-62871);
  });
  test('rejects invalid input', () => {
    for (const bad of ['', '.', '-', 'abc', '1.2.3', null, undefined]) expect(parseToMinor(bad as never)).toBeNull();
  });
  test('handles zero-decimal currencies', () => {
    expect(currencyDecimals('JPY')).toBe(0);
    expect(parseToMinor('1500', 'JPY')).toBe(1500);
    expect(formatMoney(1500, 'JPY')).toBe('¥1,500');
    expect(minorToInput(1500, 'JPY')).toBe('1500');
  });
  test('formats PHP with grouping, signs, compact and privacy', () => {
    expect(formatMoney(54875087, 'PHP')).toBe('₱548,750.87');
    expect(formatMoney(-62871, 'PHP')).toBe('-₱628.71');
    expect(formatMoney(400000, 'PHP', { sign: true })).toBe('+₱4,000.00');
    expect(formatMoney(0, 'PHP', { sign: true })).toBe('₱0.00');
    expect(formatMoney(4386500, 'PHP', { compact: true })).toBe('₱43.9K');
    expect(formatMoney(150000000, 'USD', { compact: true })).toBe('$1.5M');
    expect(formatMoney(123, 'PHP', { hidden: true })).toBe('••••••');
  });
  test('round-trips input <-> minor', () => {
    for (const v of ['0.01', '12.30', '99999.99', '1000000.00']) expect(minorToInput(parseToMinor(v)!)).toBe(v);
  });
  test('percent, ceil division, savings rate on realistic data', () => {
    expect(percent(6750_00, 8200_00)).toBe(82.3);
    expect(percent(5, 0)).toBe(0);
    expect(divideCeil(100000, 3)).toBe(33334); // ₱1,000 over 3 months → ₱333.34
    expect(savingsRate(8200_00, 6750_00)).toBe(17.7);
    expect(savingsRate(0, 100)).toBe(0);
    expect(sumMinor([8659, 3045, 26092, null, undefined])).toBe(37796);
  });
});
