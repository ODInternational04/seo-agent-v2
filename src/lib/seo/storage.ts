import "server-only";
import { sql } from "drizzle-orm";
import { db } from "../db";
import type { Scan } from "./queue";
export type Draft = { id: string; text: string; channel: string; date: string };
export type Workspace = {
  crawl: Scan;
  drafts: Draft[];
  links: { url: string; source: string; result?: string; checked?: number }[];
};
export async function readPart<K extends keyof Workspace>(id: number, key: K) {
  const r = await db.execute(
    sql`select data->'_workspace'->${key}::text as part from seo_agent.site_profiles where site_id=${id}`,
  );
  return r.rows[0]?.part as Workspace[K] | undefined;
}
export async function changePart<K extends keyof Workspace>(
  id: number,
  key: K,
  fn: (v: Workspace[K] | undefined) => Workspace[K],
) {
  return db.transaction(async (tx) => {
    const r = await tx.execute(
      sql`select data->'_workspace'->${key}::text as part from seo_agent.site_profiles where site_id=${id} for update`,
    );
    if (!r.rows.length) throw Error("Profile missing");
    const next = fn(r.rows[0].part as Workspace[K] | undefined);
    const json = JSON.stringify(next, (_, x) => (typeof x === "string" ? x.replaceAll("\u0000", "") : x));
    await tx.execute(
      sql`update seo_agent.site_profiles set data=jsonb_set(data,'{_workspace}',coalesce(data->'_workspace','{}'::jsonb)||jsonb_build_object(${key}::text,${json}::jsonb)) where site_id=${id}`,
    );
    return next;
  });
}
