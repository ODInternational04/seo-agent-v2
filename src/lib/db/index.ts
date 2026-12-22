import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

function open() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL must be set to your Supabase Postgres connection string");
  const connection = new URL(url);
  // Keep certificate validation enabled regardless of URL sslmode defaults.
  connection.searchParams.delete("sslmode");
  const pool = new pg.Pool({
    connectionString: connection.toString(),
    ssl: {
      rejectUnauthorized: true,
      ca: readFileSync(path.join(process.cwd(), "database", "supabase-ca.crt"), "utf8"),
    },
    max: 1,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
    query_timeout: 20000,
    statement_timeout: 20000,
    application_name: "seo-agent-v2",
  });
  pool.on("error", (error) => {
    console.error("Idle database connection failed", { code: "code" in error ? error.code : undefined });
  });
  // Queries have no prepared-statement names, as required by transaction pooling.
  return drizzle(pool, { schema });
}

const globalForDb = globalThis as unknown as { __seoDb?: ReturnType<typeof open> };
// Delay connecting until the first query so build-time module loading needs no database.
export const db = new Proxy({} as ReturnType<typeof open>, {
  get(_target, key) {
    const instance = globalForDb.__seoDb ?? (globalForDb.__seoDb = open());
    const value = Reflect.get(instance, key);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
export { schema };
