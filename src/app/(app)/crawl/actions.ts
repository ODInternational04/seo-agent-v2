"use server";
import { requireUser } from "@/lib/auth";
import { currentSite } from "@/lib/sites";
import { crawler } from "@/lib/seo/crawl";
import { newScan, advance, summary } from "@/lib/seo/queue";
import { readPart, changePart } from "@/lib/seo/storage";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";
export async function batch(siteId: number, id: number, revision: number, limit: number) {
  await requireUser(["owner"]);
  const site = await currentSite();
  if (!site || site.id !== siteId) throw Error("Site changed");
  let scan = await readPart(siteId, "crawl");
  if (!id) {
    const result = await db.execute(
      sql`select data->'priorityPages' as pages from seo_agent.site_profiles where site_id=${siteId}`,
    );
    const pages = result.rows[0]?.pages;
    scan = await changePart(siteId, "crawl", () =>
      newScan(
        site.domain,
        Array.isArray(pages) ? pages : [],
        [100, 1000, 5000, 20000].includes(limit) ? limit : 1000,
      ),
    );
  }
  if (!scan || scan.domain !== site.domain || scan.revision !== revision || (id && scan.id !== id))
    throw Error("Refresh to resume");
  const signal = AbortSignal.timeout(30000);
  const next = await advance(scan, crawler(signal, true), signal);
  await changePart(siteId, "crawl", (current) => {
    if (current?.id !== next.id || current.revision !== revision) throw Error("Another crawl is in progress");
    return next;
  });
  return summary(next);
}
