import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { runtime } from '../platform/runtime';
import { log } from '../utils/log';
import type { Db } from './Db';

/** State of the app database. `error` also covers platforms without the native pieces. */
export type DbState =
  { status: 'loading' } | { status: 'ready'; db: Db } | { status: 'error'; message: string };

const DbContext = createContext<DbState>({ status: 'loading' });

/** Opens the database once at start and shares it; screens that do not need it still render. */
export function DbProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DbState>(
    runtime.available
      ? { status: 'loading' }
      : { status: 'error', message: 'Needs the Android app' },
  );
  useEffect(() => {
    if (!runtime.available) return;
    let cancelled = false;
    runtime
      .openDb()
      .then((db) => {
        if (!cancelled) setState({ status: 'ready', db });
      })
      .catch(() => {
        log('db.open-failed');
        if (!cancelled) setState({ status: 'error', message: 'The database could not be opened' });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return <DbContext.Provider value={state}>{children}</DbContext.Provider>;
}

/** The database state: loading, ready with a `Db`, or an error message. */
export function useDbState(): DbState {
  return useContext(DbContext);
}
