import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { config } from '../config';

// Node.js 22.5+ / 25+ built-in SQLite (zero native compilation on Windows!)
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (location: string) => {
    exec: (sql: string) => void;
    prepare: (sql: string) => {
      all: (...params: unknown[]) => Record<string, unknown>[];
      get: (...params: unknown[]) => Record<string, unknown> | undefined;
      run: (...params: unknown[]) => { changes: number; lastInsertRowid: number | bigint };
    };
    close: () => void;
  };
};

export interface KafDatabase {
  client: 'sqlite' | 'postgres';
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  initSchema(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Converts SQLite-style `?` placeholders into PostgreSQL `$1, $2, ...` placeholders.
 */
function toPostgresParams(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

export function createDatabase(options?: {
  client?: 'sqlite' | 'postgres';
  sqlitePath?: string;
  databaseUrl?: string;
}): KafDatabase {
  const client = options?.client ?? config.dbClient;

  if (client === 'postgres') {
    const connectionString = options?.databaseUrl ?? config.databaseUrl;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required when DB_CLIENT=postgres');
    }
    const pool = new Pool({ connectionString });

    return {
      client: 'postgres',
      async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
        const res = await pool.query(toPostgresParams(sql), params);
        return res.rows as T[];
      },
      async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
        const res = await pool.query(toPostgresParams(sql), params);
        return (res.rows[0] as T) ?? null;
      },
      async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
        const res = await pool.query(toPostgresParams(sql), params);
        return { changes: res.rowCount ?? 0 };
      },
      async initSchema(): Promise<void> {
        const schemaPath = path.resolve(__dirname, 'schema.postgres.sql');
        const ddl = fs.readFileSync(schemaPath, 'utf-8');
        await pool.query(ddl);
      },
      async close(): Promise<void> {
        await pool.end();
      },
    };
  }

  // Default: Zero-setup local SQLite via Node built-in node:sqlite
  const dbPath = options?.sqlitePath ?? config.sqlitePath;
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    sqlite.exec('PRAGMA journal_mode = WAL;');
  }

  const normalizeParam = (p: unknown): string | number | bigint | Uint8Array | null => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'string' || typeof p === 'number' || typeof p === 'bigint') return p;
    if (p instanceof Uint8Array) return p;
    return JSON.stringify(p);
  };

  return {
    client: 'sqlite',
    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = sqlite.prepare(sql);
      return stmt.all(...params.map(normalizeParam)) as T[];
    },
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
      const stmt = sqlite.prepare(sql);
      const row = stmt.get(...params.map(normalizeParam));
      return (row as T) ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const stmt = sqlite.prepare(sql);
      const res = stmt.run(...params.map(normalizeParam));
      return { changes: Number(res.changes ?? 0) };
    },
    async initSchema(): Promise<void> {
      const schemaPath = path.resolve(__dirname, 'schema.sqlite.sql');
      const ddl = fs.readFileSync(schemaPath, 'utf-8');
      sqlite.exec(ddl);
    },
    async close(): Promise<void> {
      sqlite.close();
    },
  };
}
