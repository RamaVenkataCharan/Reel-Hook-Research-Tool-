import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type HookLabDb = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

type GlobalDbState = {
  __hooklabDb?: HookLabDb;
  __hooklabPglite?: PGlite;
  __hooklabPool?: Pool;
  __hooklabInitPromise?: Promise<void>;
};

const g = globalThis as unknown as GlobalDbState;

export function isPostgresConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && (url.startsWith("postgres://") || url.startsWith("postgresql://")));
}

export function getDb(): HookLabDb {
  if (g.__hooklabDb) {
    return g.__hooklabDb;
  }

  if (isPostgresConfigured()) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
    g.__hooklabPool = pool;
    g.__hooklabDb = drizzlePg(pool, { schema });
    return g.__hooklabDb;
  }

  const testMode = process.env.HOOKLAB_TEST_DB;
  if (testMode === "memory") {
    const client = new PGlite();
    g.__hooklabPglite = client;
    g.__hooklabDb = drizzlePglite(client, { schema });
    return g.__hooklabDb;
  }

  const dataDir =
    process.env.HOOKLAB_PGLITE_DIR ||
    path.join(process.cwd(), "data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  g.__hooklabPglite = client;
  g.__hooklabDb = drizzlePglite(client, { schema });
  return g.__hooklabDb;
}

export async function executeRawSql(sqlText: string): Promise<void> {
  getDb();
  if (g.__hooklabPool) {
    await g.__hooklabPool.query(sqlText);
    return;
  }
  if (g.__hooklabPglite) {
    await g.__hooklabPglite.exec(sqlText);
    return;
  }
  throw new Error("Database client not initialized");
}

export async function resetDbForTests(): Promise<void> {
  if (g.__hooklabPglite) {
    await g.__hooklabPglite.close();
  }
  if (g.__hooklabPool) {
    await g.__hooklabPool.end();
  }
  g.__hooklabDb = undefined;
  g.__hooklabPglite = undefined;
  g.__hooklabPool = undefined;
  g.__hooklabInitPromise = undefined;
}
