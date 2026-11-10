import { onDataChange } from './repo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ChangeKey } from './repo';

/**
 * Runs an async query and re-runs it whenever one of `tables` changes (any write
 * through the repository) or the screen regains focus.
 */
export function useLiveQuery<T>(fn: () => Promise<T>, tables: ChangeKey[], deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  const seq = useRef(0);
  // keep the latest query function without re-subscribing (declared first so it runs before the fetch effect)
  useEffect(() => { fnRef.current = fn; });

  const run = useCallback(async () => {
    const my = ++seq.current;
    try {
      const r = await fnRef.current();
      if (my === seq.current) {
        setData(r);
        setError(null);
      }
    } catch (e) {
      if (my === seq.current) setError(e as Error);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, deps);

  useEffect(() => {
    const key = new Set<string>(tables);
    const off = onDataChange((changed) => {
      if (changed.some((t) => key.has(t))) run();
    });
    return () => { off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables.join(','), run]);

  useFocusEffect(useCallback(() => { run(); }, [run]));

  return { data, error, loading, refresh: run };
}
