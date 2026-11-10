/** Declarative form definitions → zod schema + value conversion. Pure (unit tested). */
import { z } from 'zod';
import type { Option } from '@/components/fields';
import { isISODate } from '@/lib/dates';
import { minorToInput, parseToMinor } from '@/lib/money';

export type FieldType = 'text' | 'multiline' | 'money' | 'number' | 'decimal' | 'date' | 'time' | 'select' | 'switch' | 'image' | 'email';
export type FormValues = Record<string, string | boolean | null>;

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  options?: Option[] | ((v: FormValues) => Promise<Option[]>);
  optionsKey?: (v: FormValues) => string; // re-load async options when this changes
  allowEmpty?: boolean;
  showIf?: (v: FormValues) => boolean;
  min?: number;
  max?: number;
  section?: string;
}

/** Build a schema for the fields currently visible for `values` (hidden fields never block saving). */
export function buildSchema(allFields: FieldDef[], currency: string, values?: FormValues) {
  const fields = values ? allFields.filter((f) => !f.showIf || f.showIf(values)) : allFields;
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of fields) {
    let s: z.ZodTypeAny;
    const msg = `${f.label} is required`;
    switch (f.type) {
      case 'switch':
        s = z.boolean();
        break;
      case 'money':
        s = z.string().nullable().refine((v) => !v || parseToMinor(v, currency) !== null, 'Enter a valid amount')
          .refine((v) => !v || (parseToMinor(v, currency) ?? 0) >= 0, 'Amount cannot be negative');
        if (f.required) s = s.refine((v) => !!v && (parseToMinor(v as string, currency) ?? 0) > 0, 'Enter an amount greater than zero');
        break;
      case 'number':
      case 'decimal':
        s = z.string().nullable().refine((v) => !v || (/^-?\d*\.?\d+$/.test(v) && (f.type === 'decimal' || /^-?\d+$/.test(v))), 'Enter a valid number')
          .refine((v) => !v || f.min === undefined || Number(v) >= f.min, `Must be at least ${f.min}`)
          .refine((v) => !v || f.max === undefined || Number(v) <= f.max, `Must be at most ${f.max}`);
        if (f.required) s = s.refine((v) => !!v, msg);
        break;
      case 'date':
        s = z.string().nullable().refine((v) => !v || isISODate(v), 'Invalid date');
        if (f.required) s = s.refine((v) => !!v, msg);
        break;
      case 'time':
        s = z.string().nullable().refine((v) => !v || /^\d{2}:\d{2}$/.test(v), 'Invalid time');
        if (f.required) s = s.refine((v) => !!v, msg);
        break;
      case 'email':
        s = z.string().nullable().refine((v) => !v || z.string().email().safeParse(v).success, 'Enter a valid email');
        break;
      default:
        s = z.string().nullable().refine((v) => !v || v.length <= (f.type === 'multiline' ? 5000 : 200), 'Too long');
        if (f.required) s = s.refine((v) => typeof v === 'string' && v.trim().length > 0, msg);
    }
    shape[f.name] = s;
  }
  return z.object(shape).passthrough();
}

/** Form values → DB column values. Unknown fields pass through unchanged. */
export function formToRecord(fields: FieldDef[], v: FormValues, currency: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = v[f.name];
    if (f.showIf && !f.showIf(v)) { out[f.name] = f.type === 'switch' ? 0 : null; continue; }
    switch (f.type) {
      case 'switch': out[f.name] = raw ? 1 : 0; break;
      case 'money': out[f.name] = raw ? parseToMinor(String(raw), currency) : null; break;
      case 'number': out[f.name] = raw ? parseInt(String(raw), 10) : null; break;
      case 'decimal': out[f.name] = raw ? parseFloat(String(raw)) : null; break;
      default: out[f.name] = typeof raw === 'string' ? (raw.trim() === '' ? null : raw.trim()) : raw ?? null;
    }
  }
  return out;
}

/** DB row → form values. */
export function recordToForm(fields: FieldDef[], row: Record<string, unknown> | null, defaults: FormValues, currency: string): FormValues {
  const out: FormValues = {};
  for (const f of fields) {
    const raw = row ? row[f.name] : undefined;
    if (raw === undefined) { out[f.name] = defaults[f.name] ?? (f.type === 'switch' ? false : null); continue; }
    switch (f.type) {
      case 'switch': out[f.name] = !!raw; break;
      case 'money': out[f.name] = raw === null ? null : minorToInput(raw as number, currency); break;
      case 'number': case 'decimal': out[f.name] = raw === null ? null : String(raw); break;
      default: out[f.name] = (raw as string | null) ?? null;
    }
  }
  return out;
}
