import "server-only";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/db/schema";
import { assertProductionEnv } from "@/lib/env";

// Every database-backed request passes through here, so a missing
// production variable fails immediately with a clear message.
assertProductionEnv();

const globalForDb = globalThis as unknown as {
  pool: mysql.Pool | undefined;
};

function createPool(): mysql.Pool {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  return mysql.createPool({
    uri: connectionString,
    charset: "utf8mb4",
    timezone: "Z",
    connectionLimit: 10,
    waitForConnections: true,
    // Local MariaDB installations often use caching_sha2_password without TLS.
    // Production connects over TLS, so key retrieval stays disabled there.
    allowPublicKeyRetrieval: process.env.NODE_ENV !== "production",
  });
}

// Reuse the pool across hot reloads in development instead of leaking connections.
export const pool = globalForDb.pool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.pool = pool;
}

export const db = drizzle(pool, { schema, mode: "default" });

export type Database = typeof db;
export { schema };
