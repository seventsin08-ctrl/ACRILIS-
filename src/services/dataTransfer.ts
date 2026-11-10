/**
 * Export (CSV / PDF), backup and restore, CSV import.
 * Backups are JSON files the owner keeps; restore merges by record id and never deletes
 * data that isn't in the backup. Newer local edits win over older backup rows.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { getDriver, type SQLValue } from '@/db/driver';
import { LATEST_VERSION } from '@/db/migrations';
import { db } from '@/db/models';
import { emitChange, query, repo, requireUser } from '@/db/repo';
import { TABLES, TABLE_NAMES, type TableName, type TableSpec } from '@/db/schema';
import { csvToObjects, toCSV } from '@/lib/csv';
import { isISODate, nowISO, todayISO } from '@/lib/dates';
import { money } from '@/lib/format';
import { minorToInput, parseToMinor } from '@/lib/money';
import { getSettings, useSettings } from '@/stores/settings';
import { categoryByName, periodSummary, spendingByCategory } from './finance';
import { encryptBase64IntoVault, vaultFileBase64 } from './files';

async function shareText(name: string, content: string, mime: string) {
  const f = new File(Paths.cache, name);
  f.create({ overwrite: true });
  await f.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
}

const stamp = () => todayISO();

/** Human-friendly CSV for a table (money columns converted to decimal amounts). */
export async function exportCSV(table: TableName) {
  const rows = await repo<Record<string, unknown>>(table).list({ orderBy: 'created_at' });
  const cur = getSettings().currency;
  const spec: TableSpec = TABLES[table];
  const moneyCols = new Set(['amount', 'cost', 'est_price', 'actual_price', 'opening_balance', 'budget', 'target', 'recurring_amount', 'principal', 'balance', 'min_payment', 'purchase_price']);
  const cols = ['id', ...Object.keys(spec.columns), 'created_at', 'updated_at'];
  const out = rows.map((r) => Object.fromEntries(cols.map((c) => [c, moneyCols.has(c) && typeof r[c] === 'number' ? minorToInput(r[c] as number, cur) : r[c]])));
  await shareText(`acrilis-${table}-${stamp()}.csv`, toCSV(out, cols), 'text/csv');
}

export async function exportTransactionsCSV(start?: string, end?: string) {
  const rows = await query<Record<string, unknown>>(
    `SELECT t.date, t.kind AS type, t.amount, c.name AS category, a.name AS account, a2.name AS to_account, t.payee, t.notes
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN accounts a ON a.id = t.account_id LEFT JOIN accounts a2 ON a2.id = t.to_account_id
     WHERE t.user_id = ? AND t.deleted = 0 ${start ? 'AND t.date >= ?' : ''} ${end ? 'AND t.date <= ?' : ''} ORDER BY t.date`, [start, end].filter(Boolean) as string[]);
  await shareText(`acrilis-transactions-${stamp()}.csv`, toCSV(rows.map((r) => ({ ...r, amount: minorToInput(r.amount as number, getSettings().currency) })), ['date', 'type', 'amount', 'category', 'account', 'to_account', 'payee', 'notes']), 'text/csv');
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export async function exportPDFReport(start: string, end: string, title: string) {
  const s = await periodSummary(start, end);
  const cats = await spendingByCategory(start, end);
  const tx = await query<{ date: string; kind: string; amount: number; payee: string | null; category: string | null; account: string | null }>(
    `SELECT t.date, t.kind, t.amount, t.payee, c.name AS category, a.name AS account FROM transactions t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.user_id = ? AND t.deleted = 0 AND t.date BETWEEN ? AND ? ORDER BY t.date`, [start, end]);
  const m = (v: number) => esc(money(v, { ignorePrivacy: true }));
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#111;padding:28px}
    h1{font-size:24px;margin:0} .muted{color:#666} table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}
    th,td{text-align:left;padding:6px 4px;border-bottom:1px solid #eee} td.r,th.r{text-align:right}
    .cards{display:flex;gap:12px;margin:18px 0}.card{flex:1;border:1px solid #eee;border-radius:12px;padding:12px}.card b{font-size:18px;display:block}
  </style></head><body>
  <h1>ACRILIS · ${esc(title)}</h1><div class="muted">${esc(start)} to ${esc(end)} · generated ${esc(new Date().toLocaleString())}</div>
  <div class="cards"><div class="card">Income<b>${m(s.income)}</b></div><div class="card">Expenses<b>${m(s.expense)}</b></div><div class="card">Net<b>${m(s.net)}</b></div>
  <div class="card">Savings rate<b>${s.income > 0 ? Math.round(((s.income - s.expense) / s.income) * 1000) / 10 : 0}%</b></div></div>
  <h3>Spending by category</h3><table><tr><th>Category</th><th class="r">Amount</th><th class="r">Budget</th></tr>
  ${cats.map((c) => `<tr><td>${esc(c.name ?? 'Uncategorized')}</td><td class="r">${m(c.total)}</td><td class="r">${c.budget ? m(c.budget) : '—'}</td></tr>`).join('')}</table>
  <h3>Transactions (${tx.length})</h3><table><tr><th>Date</th><th>Type</th><th>Description</th><th>Category</th><th>Account</th><th class="r">Amount</th></tr>
  ${tx.map((t) => `<tr><td>${esc(t.date)}</td><td>${esc(t.kind)}</td><td>${esc(t.payee)}</td><td>${esc(t.category)}</td><td>${esc(t.account)}</td><td class="r">${m(t.kind === 'expense' ? -t.amount : t.amount)}</td></tr>`).join('')}</table>
  </body></html>`;
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `${title}.pdf` });
}

/* ---------------- Backup / restore ---------------- */
interface BackupFile {
  app: 'acrilis';
  format: 1;
  schemaVersion: number;
  exportedAt: string;
  settings: Record<string, unknown>;
  tables: Partial<Record<TableName, Record<string, unknown>[]>>;
  documents?: Record<string, string>; // document id → base64 (decrypted)
}

export async function createBackup(includeDocuments: boolean) {
  const d = await getDriver();
  const uid = requireUser();
  const tables: BackupFile['tables'] = {};
  for (const t of TABLE_NAMES) tables[t] = await d.all(`SELECT * FROM ${t} WHERE user_id = ?`, [uid]);
  const documents: Record<string, string> = {};
  if (includeDocuments) {
    for (const doc of (tables.documents ?? []) as { id: string; file_path: string | null; deleted: number }[]) {
      if (doc.file_path && !doc.deleted) { try { documents[doc.id] = await vaultFileBase64(doc.file_path); } catch {} }
    }
  }
  const { set, reset, ...settings } = useSettings.getState();
  void set; void reset;
  const payload: BackupFile = { app: 'acrilis', format: 1, schemaVersion: LATEST_VERSION, exportedAt: nowISO(), settings: settings as Record<string, unknown>, tables, ...(includeDocuments ? { documents } : {}) };
  await shareText(`acrilis-backup-${stamp()}.json`, JSON.stringify(payload), 'application/json');
}

export async function pickBackup(): Promise<BackupFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  const text = await new File(res.assets[0].uri).text();
  let parsed: BackupFile;
  try { parsed = JSON.parse(text); } catch { throw new Error('This file is not a valid ACRILIS backup (invalid JSON).'); }
  if (parsed?.app !== 'acrilis' || parsed.format !== 1 || typeof parsed.tables !== 'object') throw new Error('This file is not an ACRILIS backup.');
  if (parsed.schemaVersion > LATEST_VERSION) throw new Error('This backup was made by a newer version of ACRILIS. Update the app first.');
  return parsed;
}

export function summarizeBackup(b: BackupFile) {
  return Object.entries(b.tables).map(([t, rows]) => ({ table: t, count: (rows ?? []).filter((r) => !r.deleted).length })).filter((x) => x.count > 0);
}

/** Merge a backup into the current account. Returns counts of inserted/updated/skipped rows. */
export async function restoreBackup(b: BackupFile, opts: { restoreSettings: boolean }) {
  const d = await getDriver();
  const uid = requireUser();
  let inserted = 0, updated = 0, skipped = 0;
  await d.transaction(async () => {
    for (const t of TABLE_NAMES) {
      const spec: TableSpec = TABLES[t];
      const cols = Object.keys(spec.columns);
      for (const raw of b.tables[t] ?? []) {
        if (typeof raw.id !== 'string' || !raw.id) { skipped++; continue; }
        const existing = await d.first<{ user_id: string; updated_at: string }>(`SELECT user_id, updated_at FROM ${t} WHERE id = ?`, [raw.id]);
        if (existing && existing.user_id !== uid) { skipped++; continue; } // never touch other accounts' rows
        if (existing && existing.updated_at >= String(raw.updated_at ?? '')) { skipped++; continue; }
        const vals = cols.map((c) => (raw[c] === undefined ? null : (raw[c] as SQLValue)));
        const sys = { id: raw.id, user_id: uid, created_at: String(raw.created_at ?? nowISO()), updated_at: String(raw.updated_at ?? nowISO()), deleted: raw.deleted ? 1 : 0, sync_status: 'pending', remote_updated_at: null };
        if (existing) {
          await d.run(`UPDATE ${t} SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ?, deleted = ?, sync_status = 'pending' WHERE id = ? AND user_id = ?`, [...vals, sys.updated_at, sys.deleted, raw.id, uid]);
          updated++;
        } else {
          const all = [...Object.keys(sys), ...cols];
          await d.run(`INSERT INTO ${t} (${all.join(',')}) VALUES (${all.map(() => '?').join(',')})`, [...(Object.values(sys) as SQLValue[]), ...vals]);
          inserted++;
        }
      }
    }
  });
  // restore encrypted document files
  for (const [docId, b64] of Object.entries(b.documents ?? {})) {
    try {
      const path = await encryptBase64IntoVault(b64);
      await d.run('UPDATE documents SET file_path = ?, encrypted = 1 WHERE id = ? AND user_id = ?', [path, docId, uid]);
    } catch {}
  }
  if (opts.restoreSettings && b.settings) {
    const allowed = Object.keys(useSettings.getState()).filter((k) => typeof (useSettings.getState() as unknown as Record<string, unknown>)[k] !== 'function');
    useSettings.getState().set(Object.fromEntries(Object.entries(b.settings).filter(([k]) => allowed.includes(k))) as never);
  }
  emitChange([...TABLE_NAMES]);
  return { inserted, updated, skipped };
}

/* ---------------- CSV import (transactions) ---------------- */
export async function importTransactionsCSV(): Promise<{ imported: number; errors: string[] } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  const rows = csvToObjects(await new File(res.assets[0].uri).text());
  if (!rows.length) throw new Error('The CSV file is empty.');
  if (!('date' in rows[0]) || !('amount' in rows[0])) throw new Error('CSV needs at least "date" and "amount" columns (optional: type, category, account, payee, notes).');
  const cur = getSettings().currency;
  const accounts = await db.accounts.list();
  const errors: string[] = [];
  let imported = 0;
  await (await getDriver()).transaction(async () => {
    for (const [i, r] of rows.entries()) {
      const line = i + 2;
      if (!isISODate(r.date)) { errors.push(`Line ${line}: date must be YYYY-MM-DD`); continue; }
      let amt = parseToMinor(r.amount, cur);
      if (amt === null) { errors.push(`Line ${line}: invalid amount`); continue; }
      let kind = (r.type || r.kind || '').toLowerCase();
      if (!['income', 'expense', 'transfer'].includes(kind)) kind = amt < 0 ? 'expense' : 'income';
      amt = Math.abs(amt);
      if (kind === 'transfer') { errors.push(`Line ${line}: transfers are not imported`); continue; }
      let categoryId: string | null = null;
      if (r.category) {
        const c = await categoryByName(r.category, kind as 'income' | 'expense');
        categoryId = c?.id ?? (await db.categories.insert({ name: r.category, kind: kind as 'income' | 'expense', icon: 'pricetag-outline', color: '#8E8E93', budget: null }, { silent: true }));
      }
      const acc = accounts.find((a) => a.name.toLowerCase() === (r.account ?? '').toLowerCase()) ?? accounts[0];
      await db.transactions.insert({ kind: kind as 'income' | 'expense', amount: amt, date: r.date, category_id: categoryId, account_id: acc?.id ?? null, payee: r.payee || r.description || null, notes: r.notes || null, source_type: 'import' }, { silent: true });
      imported++;
    }
  });
  emitChange(['transactions', 'categories']);
  return { imported, errors };
}

/** Removes every local record for the current user (used by account deletion / data wipe). */
export async function wipeLocalUserData() {
  const d = await getDriver();
  const uid = requireUser();
  await d.transaction(async () => {
    for (const t of TABLE_NAMES) await d.run(`DELETE FROM ${t} WHERE user_id = ?`, [uid]);
    for (const t of ['notification_log', 'suggestion_state', 'activity', 'sync_conflicts', 'kv']) await d.run(`DELETE FROM ${t} WHERE user_id = ?`, [uid]);
  });
}
