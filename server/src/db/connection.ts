import mysql from 'mysql2/promise';
import { AsyncLocalStorage } from 'node:async_hooks';

// Environment / Config
export const MYSQL_CONFIG = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: parseInt(process.env.MYSQL_PORT || '3306', 10),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'rsm_db',
  waitForConnections: true,
  connectionLimit: 25,
  queueLimit: 0,
  dateStrings: true,
  decimalNumbers: true,
  multipleStatements: true,
  typeCast: function (field: any, next: any) {
    if (field.type === 'TINY' && field.length === 1) {
      const val = field.string();
      return val === null ? null : Number(val);
    }
    return next();
  }
};

// Check if a connection string is provided (e.g. DATABASE_URL or MYSQL_URL)
export function getPoolConfig(): mysql.PoolOptions {
  const url = process.env.DATABASE_URL || process.env.MYSQL_URL;
  if (url && (url.startsWith('mysql://') || url.startsWith('mysqls://'))) {
    const parsed = new URL(url);
    const isRemote = parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost';
    const useSsl =
      process.env.MYSQL_SSL === 'true' ||
      url.includes('ssl=') ||
      url.includes('sslMode=') ||
      parsed.protocol === 'mysqls:' ||
      parsed.hostname.includes('tidbcloud.com') ||
      parsed.hostname.includes('aivencloud.com') ||
      (isRemote && process.env.MYSQL_SSL !== 'false');

    return {
      host: parsed.hostname || '127.0.0.1',
      port: parseInt(parsed.port || '3306', 10),
      user: decodeURIComponent(parsed.username || 'root'),
      password: decodeURIComponent(parsed.password || ''),
      database: parsed.pathname.replace(/^\//, '') || 'rsm_db',
      waitForConnections: true,
      connectionLimit: 25,
      queueLimit: 0,
      dateStrings: true,
      decimalNumbers: true,
      multipleStatements: true,
      ssl: useSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
      typeCast: MYSQL_CONFIG.typeCast
    };
  }

  const host = process.env.MYSQL_HOST || '127.0.0.1';
  const isRemote = host !== '127.0.0.1' && host !== 'localhost';
  const useSsl =
    process.env.MYSQL_SSL === 'true' ||
    host.includes('tidbcloud.com') ||
    host.includes('aivencloud.com') ||
    (isRemote && process.env.MYSQL_SSL !== 'false');

  return {
    ...MYSQL_CONFIG,
    ssl: useSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined
  };
}

// Bootstrap: Ensure database exists on server
let poolInstance: mysql.Pool | null = null;
let isInitialized = false;

export async function ensureDatabaseExists(): Promise<void> {
  const config = getPoolConfig();
  const dbName = config.database as string;

  try {
    const adminConn = await mysql.createConnection({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      ssl: config.ssl
    });

    await adminConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await adminConn.end();
  } catch (err: any) {
    console.warn(`[RSM Database Notice] Could not run bootstrap CREATE DATABASE: ${err.message}. Assuming database exists.`);
  }
}

export function getPool(): mysql.Pool {
  if (!poolInstance) {
    poolInstance = mysql.createPool(getPoolConfig());
  }
  return poolInstance;
}

// AsyncLocalStorage tracks the connection participating in an active transaction
const txStorage = new AsyncLocalStorage<mysql.PoolConnection>();

export interface RunResult {
  changes: number | bigint;
  lastInsertRowid: number | bigint;
}

function getActiveExecutor(): mysql.Pool | mysql.PoolConnection {
  const activeTxConn = txStorage.getStore();
  if (activeTxConn) {
    return activeTxConn;
  }
  return getPool();
}

export const dbHelper = {
  async get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
    const executor = getActiveExecutor();
    const [rows] = await executor.query(sql, params);
    const list = rows as any[];
    return list && list.length > 0 ? (list[0] as T) : undefined;
  },

  async all<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    const executor = getActiveExecutor();
    const [rows] = await executor.query(sql, params);
    return (rows as T[]) || [];
  },

  async run(sql: string, params: any[] = []): Promise<RunResult> {
    const executor = getActiveExecutor();
    const [result] = await executor.query(sql, params);
    const header = result as mysql.ResultSetHeader;
    return {
      changes: header.affectedRows || 0,
      lastInsertRowid: header.insertId || 0
    };
  },

  async exec(sql: string): Promise<void> {
    const executor = getActiveExecutor();
    await executor.query(sql);
  },

  async logAudit(
    userId: number | null,
    action: string,
    entityType: string,
    entityId: string | number | null = null,
    details: string | null = null,
    ip: string | null = null,
    businessId: string | null = null
  ): Promise<void> {
    const executor = getActiveExecutor();
    const sql = `
      INSERT INTO audit_logs (business_id, user_id, action, entity_type, entity_id, details, ip_address, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `;
    await executor.query(sql, [
      businessId,
      userId,
      action,
      entityType,
      entityId !== null ? String(entityId) : null,
      details,
      ip
    ]);
  },

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const activeTxConn = txStorage.getStore();
    // If already inside a transaction, reuse the same transaction connection
    if (activeTxConn) {
      return await fn();
    }

    const pool = getPool();
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      const result = await txStorage.run(connection, () => fn());
      await connection.commit();
      return result;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
};

// Direct DB compatibility facade
export const db = {
  async exec(sql: string): Promise<void> {
    await dbHelper.exec(sql);
  },
  async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    return await dbHelper.all<T>(sql, params);
  }
};

export async function closeDatabase(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
