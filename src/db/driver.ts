/**
 * Minimal database driver interface. The app uses expo-sqlite; unit tests plug in
 * Node's built-in SQLite so migrations and repositories are tested against a real engine.
 */
export type SQLValue = string | number | null;

export interface Driver {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SQLValue[]): Promise<{ changes: number }>;
  all<T = Record<string, unknown>>(sql: string, params?: SQLValue[]): Promise<T[]>;
  first<T = Record<string, unknown>>(sql: string, params?: SQLValue[]): Promise<T | null>;
  transaction(fn: () => Promise<void>): Promise<void>;
}

let current: Driver | null = null;
let initPromise: Promise<Driver> | null = null;
let factory: (() => Promise<Driver>) | null = null;

export function setDriverFactory(f: () => Promise<Driver>) {
  factory = f;
  current = null;
  initPromise = null;
}

export function getDriver(): Promise<Driver> {
  if (current) return Promise.resolve(current);
  if (!factory) throw new Error('Database driver not configured');
  if (!initPromise) {
    initPromise = factory().then((d) => {
      current = d;
      return d;
    });
  }
  return initPromise;
}
