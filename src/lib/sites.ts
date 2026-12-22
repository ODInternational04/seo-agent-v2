import "server-only";
import { cookies } from "next/headers";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "./db";
import type { Site } from "./db/schema";

export const SITE_COOKIE = "seo_site";

export async function listSites(): Promise<Site[]> {
  return (await db.select().from(schema.sites).orderBy(asc(schema.sites.name)));
}

export async function getSite(id: number): Promise<Site | undefined> {
  return (await db.select().from(schema.sites).where(eq(schema.sites.id, id)))[0];
}

/** The site chosen in the switcher, or the first site when none (or a deleted one) is chosen. */
export async function currentSite(): Promise<Site | null> {
  const all = (await listSites());
  if (all.length === 0) return null;
  const chosen = Number((await cookies()).get(SITE_COOKIE)?.value);
  return all.find((s) => s.id === chosen) ?? all[0];
}

export async function selectSite(id: number) {
  (await cookies()).set(SITE_COOKIE, String(id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
}
