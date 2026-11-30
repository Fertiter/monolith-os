import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from './schema';
import { initializeCleanDatabase, type SqliteDatabase } from './seed';
import { ensureSyncSchema } from './syncSchema';
import { buildDatabaseExportPayload } from './coreOps';

export * from './coreOps';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function openDatabase(userDataDir: string): SqliteDatabase {
  fs.mkdirSync(userDataDir, { recursive: true });
  const dbPath = path.join(userDataDir, 'monolith.db');
  const raw = new DatabaseSync(dbPath);
  const db: SqliteDatabase = {
    exec: (sql: string) => raw.exec(sql),
    prepare: (sql: string) => {
      const stmt = raw.prepare(sql);
      return {
        run: (...params: any[]) => stmt.run(...params),
        get: (...params: any[]) => stmt.get(...params),
        all: (...params: any[]) => stmt.all(...params),
      };
    },
    close: () => raw.close(),
  };
  db.exec(SCHEMA_SQL);
  initializeCleanDatabase(db);
  ensureSyncSchema(db, 'PC');
  return db;
}

export function exportDatabaseJson(db: SqliteDatabase, exportDir: string): { path: string } {
  fs.mkdirSync(exportDir, { recursive: true });
  const now = new Date();
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(
    now.getHours()
  )}${pad2(now.getMinutes())}`;
  const outPath = path.join(exportDir, `monolith-backup-${stamp}.json`);
  const payload = buildDatabaseExportPayload(db);
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf-8');
  return { path: outPath };
}
