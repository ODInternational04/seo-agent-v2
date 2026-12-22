import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

function open() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL must be set to your Supabase Postgres connection string");
  // Supabase transaction pooling does not support prepared statements.
  const client = postgres(url, {
    prepare: false,
    max: 1,
    idle_timeout: 20,
    connect_timeout: 15,
    queue_timeout: 20,
    query_timeout: 20,
    // The schema only uses built-in types; skip startup type discovery.
    fetch_types: false,
    connection: { statement_timeout: 20000 },
  });
  return drizzle(client, { schema });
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
