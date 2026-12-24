import "server-only";
import { sql, eq } from "drizzle-orm";
import { db, schema } from "../db";
import type { Site } from "../db/schema";
import { compareSearch, googleConfigured, inspectIndex } from "../google";
import { crawler, rootHost } from "./crawl";
import { generate, performanceReport } from "./providers";
import { readPart } from "./storage";
import { report, targets, type Report } from "./report";

type Run = {
  id: number;
  started: string;
  source: string;
  status: string;
  report: Pick<Report, "results"> | null;
  decisions: Record<string, string>;
};
type State = { runs: Run[]; snapshot: Report["snapshot"] };
function state(value: unknown): State {
  return (value ?? { runs: [], snapshot: [] }) as State;
}
export async function history(siteId: number) {
  const data = await db.execute(
    sql`SELECT data->'_seoReports' AS reports FROM seo_agent.site_profiles WHERE site_id=${siteId}`,
  );
  return state(data.rows[0]?.reports).runs;
}

// Lock only during short read/modify/write operations, never during a crawl.
async function update(siteId: number, change: (s: State) => boolean) {
  return db.transaction(async (tx) => {
    const result = await tx.execute(
      sql`SELECT data->'_seoReports' AS reports FROM seo_agent.site_profiles WHERE site_id=${siteId} FOR UPDATE`,
    );
    if (!result.rows.length) throw Error("Missing profile");
    const current = state(result.rows[0].reports);
    if (!change(current)) return false;
    const json = JSON.stringify(current, (_, value) =>
      typeof value === "string" ? value.replaceAll("\u0000", "") : value,
    );
    await tx.execute(
      sql`UPDATE seo_agent.site_profiles SET data=jsonb_set(data,'{_seoReports}',${json}::jsonb) WHERE site_id=${siteId}`,
    );
    return true;
  });
}
export async function decide(siteId: number, id: number, idx: number, value: string) {
  await update(siteId, (s) => {
    const row = s.runs.find((r) => r.id === id);
    if (!row?.report?.results[idx]) return false;
    row.decisions[idx] = value;
    return true;
  });
}
export async function run(site: Site, useLuna = false) {
  const id = Date.now();
  let baseline: Report["snapshot"] = [];
  const reserved = await update(site.id, (s) => {
    const last = s.runs[0];
    if (last && id - last.id < (last.status === "running" ? 300000 : 60000)) return false;
    if (last?.status === "running") last.status = "failed";
    baseline = s.snapshot;
    s.runs.unshift({
      id,
      started: new Date(id).toISOString(),
      source: "manual",
      status: "running",
      report: null,
      decisions: {},
    });
    s.runs = s.runs.slice(0, 12);
    return true;
  });
  if (!reserved) return "busy";
  try {
    const profile =
      (
        await db
          .select({ data: sql<Record<string, unknown>>`data - '_seoReports' - '_workspace'` })
          .from(schema.siteProfiles)
          .where(eq(schema.siteProfiles.siteId, site.id))
      )[0]?.data ?? {};
    const conns = await db.select().from(schema.connections).where(eq(schema.connections.siteId, site.id));
    const { pages, rivals, referrals } = targets(site, profile);
    const visit = crawler(AbortSignal.timeout(24000));
    async function sample() {
      const found = [];
      for (const url of pages) found.push(await visit(url));
      const links = found[0]?.data?.links ?? [];
      for (const link of links) {
        if (found.length >= 5) break;
        if (
          rootHost(new URL(link).hostname) === rootHost(site.domain) &&
          !found.some((x) => x.url === link) &&
          !pages.includes(link) &&
          !new URL(link).pathname.match(/\.[a-z0-9]{2,5}$/i)
        )
          found.push(await visit(link));
      }
      return found;
    }
    const google = async (provider: string) => {
      const conn = conns.find((c) => c.provider === provider && c.status === "connected" && c.propertyId);
      const label = provider === "gsc" ? "Search Console" : "Google Analytics";
      if (!googleConfigured() || !conn) return label + " · Connect a property in Connections.";
      try {
        const trend = await compareSearch(conn);
        const coverage =
          provider === "gsc" && pages[0]
            ? "\nHomepage indexing · " + (await inspectIndex(conn, pages[0]).catch(() => "Inspection unavailable"))
            : "";
        return label + " · " + conn.propertyName + "\n" + trend + coverage;
      } catch {
        return label + " · Data unavailable. Check property access and reconnect.";
      }
    };
    const [own, competitors, external, metrics, ai, speed] = await Promise.all([
      sample(),
      Promise.all(rivals.map(visit)),
      Promise.all(referrals.map(visit)),
      Promise.all(["gsc", "ga4"].map(google)),
      useLuna ? generate(profile) : Promise.resolve({}),
      pages[0]
        ? performanceReport(pages[0]).catch(() => "PageSpeed timed out or unavailable.")
        : "Missing homepage",
    ]);
    const output = report(site, profile, own, competitors, external, baseline, metrics, ai, speed);
    // Reuse saved evidence. No paid or publishing connector is invoked by a report.
    const links = await readPart(site.id, "links");
    if (links?.length) {
      const result = output.results.find((r) => r.name === "Off-page & backlinks");
      if (result) {
        result.evidence = "Manual checks and saved discovery results";
        result.lines = [
          `${links.filter((l) => l.result?.startsWith("Verified")).length} verified of ${links.length} discovery candidates. ${links.filter((l) => !l.checked).length} awaiting verification.`,
          ...links
            .filter((l) => l.checked)
            .slice(0, 5)
            .map((l) => l.url + " · " + l.result),
          ...(referrals.length ? result.lines : []),
        ];
      }
    }
    const scan = (
      await db.execute(sql`select jsonb_array_length(data#>'{_workspace,crawl,rows}') as total,
      jsonb_array_length(data#>'{_workspace,crawl,queue}') as pending,
      data#>>'{_workspace,crawl,domain}' as domain from seo_agent.site_profiles where site_id=${site.id}`)
    ).rows[0];
    if (scan?.domain === site.domain)
      output.results[0].lines.unshift(
        `Saved site crawl · ${scan.total} URLs checked, ${scan.pending} queued. See Site crawl for page findings.`,
      );
    for (const [provider, section] of [
      ["gbp", "Local SEO"],
      ["merchant", "Technical & indexing"],
    ]) {
      const c = conns.find((c) => c.provider === provider && c.status === "connected");
      if (c?.lastCheckSummary)
        output.results
          .find((r) => r.name === section)
          ?.lines.push(
            "Saved " +
              c.propertyName +
              " · " +
              c.lastCheckedAt?.toISOString().slice(0, 10) +
              "\n" +
              c.lastCheckSummary.slice(0, 2000),
          );
    }
    await update(site.id, (s) => {
      const row = s.runs.find((r) => r.id === id);
      if (!row || row.status !== "running") return false;
      row.status = "complete";
      row.report = { results: output.results };
      s.snapshot = output.snapshot;
      return true;
    });
    return "complete";
  } catch {
    await update(site.id, (s) => {
      const row = s.runs.find((r) => r.id === id);
      if (!row) return false;
      row.status = "failed";
      return true;
    });
    return "failed";
  }
}
