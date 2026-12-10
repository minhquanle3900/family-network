import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Db, migrate, Param } from './db';

/** SQLite through Node's built-in driver (no native module to build); ':memory:' for tests. */
export const openDatabase = (path: string): Db & { close(): void } => {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const sqlite = new DatabaseSync(path);
  sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  const db = {
    exec: (sql: string) => sqlite.exec(sql),
    prepare: (sql: string) => {
      const statement = sqlite.prepare(sql);
      return {
        get: (...params: Param[]) => statement.get(...params),
        all: (...params: Param[]) => statement.all(...params),
        run: (...params: Param[]) => statement.run(...params),
      };
    },
    transaction: <T>(fn: () => T): T => {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => sqlite.close(),
  };
  migrate(db);
  return db;
};
