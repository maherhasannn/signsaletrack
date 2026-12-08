import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pool?: Pool };
const pool = globalForDb.pool ?? new Pool({ connectionString: process.env.DATABASE_URL });
if (!globalForDb.pool) {
  // Neon closes idle connections; without a listener that surfaces as an unhandled error.
  pool.on("error", (e: Error) => console.warn("[db] idle client error:", e.message));
}
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

export const db = drizzle(pool, { schema });
export type DB = typeof db;
export * as t from "./schema";
