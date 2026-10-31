// @ts-ignore
const { DatabaseSync } = (process as any).getBuiltinModule ? (process as any).getBuiltinModule('node:sqlite') : require('node:sqlite');
import path from 'path';
import fs from 'fs';

const DB_DIR = path.resolve(__dirname, '../../data');
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const DB_PATH = process.env.SQLITE_DB_PATH || path.join(DB_DIR, 'rsm.db');

export const db = new DatabaseSync(DB_PATH);

// Configure SQLite for high performance and integrity
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');
db.exec('PRAGMA busy_timeout = 5000;');

export interface RunResult {
  changes: number | bigint;
  lastInsertRowid: number | bigint;
}

export const dbHelper = {
  get<T = any>(sql: string, params: any[] = []): T | undefined {
    const stmt = db.prepare(sql);
    return stmt.get(...params) as T | undefined;
  },

  all<T = any>(sql: string, params: any[] = []): T[] {
    const stmt = db.prepare(sql);
    return stmt.all(...params) as T[];
  },

  run(sql: string, params: any[] = []): RunResult {
    const stmt = db.prepare(sql);
    return stmt.run(...params);
  },

  logAudit(
    userId: number | null,
    action: string,
    entityType: string,
    entityId: string | number | null = null,
    details: string | null = null,
    ip: string | null = null
  ): void {
    const stmt = db.prepare(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)'
    );
    stmt.run(userId, action, entityType, entityId !== null ? String(entityId) : null, details, ip);
  },

  transaction<T>(fn: () => T): T {
    db.exec('BEGIN TRANSACTION;');
    try {
      const result = fn();
      db.exec('COMMIT;');
      return result;
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }
};
