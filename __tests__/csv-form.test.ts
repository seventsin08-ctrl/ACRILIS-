import { csvToObjects, parseCSV, toCSV } from '@/lib/csv';
import { buildSchema, formToRecord, recordToForm, type FieldDef } from '@/features/formKit';

describe('csv', () => {
  test('round trip with quotes, commas and newlines', () => {
    const rows = [{ a: 'x,y', b: 'say "hi"', c: 'line1\nline2' }, { a: 1, b: null, c: '' }];
    const text = toCSV(rows);
    expect(parseCSV(text)).toEqual([['a', 'b', 'c'], ['x,y', 'say "hi"', 'line1\nline2'], ['1', '', '']]);
  });
  test('escapes spreadsheet formulas but not negative numbers', () => {
    const t = toCSV([{ v: '=HYPERLINK("x")' }, { v: '-12.50' }, { v: '@SUM(A1)' }]);
    expect(t).toContain(`"'=HYPERLINK(""x"")"`);
    expect(t).toContain('\r\n-12.50\r\n');
    expect(t).toContain("'@SUM(A1)");
  });
  test('objects keyed by lowercase header, BOM stripped', () => {
    expect(csvToObjects('﻿Date,Amount,Payee\r\n2026-11-01,86.59,Amazon.com\r\n')).toEqual([{ date: '2026-11-01', amount: '86.59', payee: 'Amazon.com' }]);
  });
});

describe('form kit', () => {
  const fields: FieldDef[] = [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'amount', label: 'Amount', type: 'money', required: true },
    { name: 'year', label: 'Year', type: 'number', min: 1900, max: 2100 },
    { name: 'due', label: 'Due', type: 'date' },
    { name: 'active', label: 'Active', type: 'switch' },
    { name: 'to', label: 'To', type: 'text', required: true, showIf: (v) => v.kind === 'transfer' },
  ];
  test('validates required, money, ranges and dates', () => {
    const r = buildSchema(fields, 'PHP', {}).safeParse({ name: ' ', amount: '0', year: '1800', due: '2026-13-01', active: false });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['name', 'amount', 'year', 'due']));
  });
  test('hidden conditional fields do not block saving', () => {
    const v = { name: 'Meralco', amount: '3500', year: null, due: '2026-11-15', active: true, kind: 'expense' };
    expect(buildSchema(fields, 'PHP', v).safeParse(v).success).toBe(true);
    expect(buildSchema(fields, 'PHP', { ...v, kind: 'transfer' }).safeParse({ ...v, kind: 'transfer' }).success).toBe(false);
  });
  test('converts between form values and records', () => {
    const rec = formToRecord(fields, { name: ' Car ', amount: '1,234.50', year: '2020', due: '', active: true, to: 'x' }, 'PHP');
    expect(rec).toEqual({ name: 'Car', amount: 123450, year: 2020, due: null, active: 1, to: null });
    expect(recordToForm(fields, { name: 'Car', amount: 123450, year: 2020, due: null, active: 1, to: null }, {}, 'PHP'))
      .toEqual({ name: 'Car', amount: '1234.50', year: '2020', due: null, active: true, to: null });
  });
});
