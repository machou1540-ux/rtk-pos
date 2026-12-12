import initSqlJs from 'sql.js';
import { env } from '../env';

// sql.js types are incomplete; we use a minimal typed wrapper.
type SqlDatabase = {
  run: (sql: string, params?: unknown[]) => void;
  prepare: (sql: string) => {
    bind: (params: unknown[]) => void;
    run: (params?: unknown[]) => void;
    step: () => boolean;
    getAsObject: (params?: unknown[]) => Record<string, unknown> | null;
    free: () => void;
  };
  export: () => Uint8Array;
};

let dbInstance: SqlDatabase | null = null;

export async function getDb(): Promise<SqlDatabase> {
  if (dbInstance) return dbInstance;

  const SQL = await initSqlJs();
  const db = new SQL.Database() as unknown as SqlDatabase;
  db.run('PRAGMA foreign_keys = ON');
  dbInstance = db;
  return db;
}

export async function exec(
  sql: string,
  params: unknown[] = []
): Promise<void> {
  const db = await getDb();
  db.run(sql, params);
}

export async function query(
  sql: string,
  params: unknown[] = []
): Promise<Record<string, unknown>[]> {
  const db = await getDb();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const row = stmt.step() ? stmt.getAsObject() : null;
  const rows = row ? [row] : [];
  stmt.free();
  return rows;
}

/**
 * queryAll — retourne toutes les lignes d'un SELECT.
 * Utilise bind() + step() + getAsObject() pour itérer correctement sur les
 * résultats (getAsObject() sans argument n'avance PAS le curseur dans
 * cette version de sql.js).
 */
export async function queryAll(
  sql: string,
  params: unknown[] = []
): Promise<Record<string, unknown>[]> {
  const db = await getDb();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: Record<string, unknown>[] = [];
  try {
    while (stmt.step()) {
      rows.push(stmt.getAsObject()!);
    }
  } finally {
    stmt.free();
  }
  return rows;
}

export async function loadDbFromFile(filePath: string): Promise<void> {
  // sql.js works in-memory; persistence is handled via export()/import().
  // This is a placeholder for future file-based persistence.
  void filePath;
  await getDb();
}

export { env };
