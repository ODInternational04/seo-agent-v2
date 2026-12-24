"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, and, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { currentSite } from "@/lib/sites";
import { getConnection, referralURLs } from "@/lib/google";
import { encrypt, decrypt } from "@/lib/secrets";
import { catalogue, valid, paid, needsInput } from "@/lib/integrations/catalog";
import { execute, Notice, externalLinks } from "@/lib/integrations/adapters";
import { changePart, readPart } from "@/lib/seo/storage";
import { crawler, rootHost } from "@/lib/seo/crawl";
const text = (f: FormData, k: string) => String(f.get(k) || "").trim();
async function selected(f: FormData, review = false) {
  await requireUser(review ? ["owner", "reviewer"] : ["owner"]);
  const site = await currentSite();
  if (!site || site.id !== Number(f.get("site"))) redirect("/connections?error=Website+changed");
  return site;
}
async function addLinks(id: number, source: string, links: string[]) {
  await changePart(id, "links", (old = []) => {
    const seen = new Set(old.map((x) => x.url));
    return [...old, ...links.filter((url) => !seen.has(url)).map((url) => ({ url, source }))].slice(0, 500);
  });
}
function done(name: string, message: string) {
  revalidatePath("/connections");
  redirect("/connections?notice=" + encodeURIComponent(message) + "&open=" + name + "#" + name);
}
export async function providerAction(f: FormData) {
  const site = await selected(f),
    p = text(f, "provider"),
    action = text(f, "action");
  if (!valid(p)) return;
  const info = catalogue[p];
  const where = and(eq(schema.connections.siteId, site.id), eq(schema.connections.provider, p));
  if (action === "remove") {
    await db.delete(schema.connections).where(where);
    done(p, "Settings removed.");
  }
  if (action === "save") {
    const config = info.fields.map((_, i) => text(f, "field" + i));
    if (!config.length || config.some((v) => !v || v.length > 8000)) done(p, "Complete all fields.");
    const values = {
      encryptedTokens: encrypt(JSON.stringify(config)),
      connectedAt: new Date(),
      status: "needs_property" as const,
      lastCheckSummary: null,
      lastCheckedAt: null,
      lastError: null,
    };
    await db
      .insert(schema.connections)
      .values({ siteId: site.id, provider: p, ...values })
      .onConflictDoUpdate({ target: [schema.connections.siteId, schema.connections.provider], set: values });
    done(p, "Settings saved. Run a check to verify access.");
  }
  if (!Object.hasOwn(info.actions, action)) return;
  if ((paid(p, action) || action === "submit") && !f.has("confirm")) done(p, "Confirm this action first.");
  const conn = await getConnection(site.id, p);
  if (info.fields.length && !conn?.encryptedTokens) done(p, "Save credentials first.");
  const input = text(f, "input");
  if (needsInput(action) && !input) done(p, "Enter a value for this request.");
  if (input.length > 12000) done(p, "Shorten the request.");
  let message = "Results saved.";
  try {
    const config = conn?.encryptedTokens ? JSON.parse(decrypt(conn.encryptedTokens)) : [];
    const brand =
      p === "magnific"
        ? (
            await db.execute(
              sql`select data->>'brandColours' as colours from seo_agent.site_profiles where site_id=${site.id}`,
            )
          ).rows[0]?.colours
        : "";
    const output = await execute(p, action, config, site.domain, input, String(brand || ""));
    if (output.links) await addLinks(site.id, info.name, output.links);
    const checked = new Date();
    const result = {
      status: "connected" as const,
      lastCheckSummary: (output.text.trim() || "No results returned.").slice(0, 24000).replaceAll("\u0000", ""),
      lastCheckedAt: checked,
      lastError: null,
    };
    if (conn) await db.update(schema.connections).set(result).where(eq(schema.connections.id, conn.id));
    else
      await db
        .insert(schema.connections)
        .values({ siteId: site.id, provider: p, connectedAt: checked, ...result })
        .onConflictDoUpdate({ target: [schema.connections.siteId, schema.connections.provider], set: result });
  } catch (err) {
    message =
      err instanceof Notice
        ? err.message
        : "Request failed. Check credentials, permissions and input. Check provider history before retrying a paid request.";
    if (conn)
      await db
        .update(schema.connections)
        .set({ status: "error", lastError: message })
        .where(eq(schema.connections.id, conn.id));
  }
  done(p, message);
}

export async function backlinks(f: FormData) {
  const site = await selected(f),
    action = text(f, "action");
  if (action === "verify") {
    const list = (await readPart(site.id, "links")) || [];
    const next = [...list].sort((a, b) => (a.checked || 0) - (b.checked || 0)).slice(0, 8);
    const visit = crawler(AbortSignal.timeout(23000), true);
    const results = await Promise.all(
      next.map(async (item) => {
        const page = await visit(item.url);
        const found = page.data?.links.find((url) => rootHost(new URL(url).hostname) === rootHost(site.domain));
        return {
          ...item,
          checked: Date.now(),
          result: found
            ? "Verified → " + found
            : page.data
              ? "No link in static HTML"
              : page.issue || "Unavailable",
        };
      }),
    );
    await changePart(site.id, "links", (old) => (old || []).map((x) => results.find((r) => r.url === x.url) || x));
    done("backlinks", results.length + " pages checked.");
  }
  if (action === "delete") {
    await changePart(site.id, "links", (old) => (old || []).filter((x) => x.url !== text(f, "url")));
    done("backlinks", "Candidate removed.");
  }
  const ga = action === "ga4";
  let urls: unknown[] = text(f, "urls").split(/\s+/);
  if (ga) {
    const conn = await getConnection(site.id, "ga4");
    if (!conn) done("backlinks", "Connect GA4 first.");
    try {
      urls = await referralURLs(conn);
    } catch {
      done("backlinks", "GA4 referrers unavailable. Check the selected property.");
    }
  }
  const links = externalLinks(urls, site.domain);
  await addLinks(site.id, ga ? "GA4 referrals" : "Manual import", links);
  done("backlinks", links.length + " candidate URLs found. Duplicate entries are skipped.");
}
export async function plan(f: FormData) {
  const site = await selected(f, true);
  const id = text(f, "id"),
    channel = text(f, "channel"),
    date = text(f, "date"),
    body = text(f, "body");
  if (id) await changePart(site.id, "drafts", (old) => (old || []).filter((x) => x.id !== id));
  else if (channel && body && /^\d{4}-\d\d-\d\d$/.test(date))
    await changePart(site.id, "drafts", (old) => {
      if (old && old.length >= 100) throw Error("Draft list full");
      return [
        ...(old || []),
        { channel: channel.slice(0, 50), date, text: body.slice(0, 3000), id: crypto.randomUUID() },
      ].sort((a, b) => a.date.localeCompare(b.date));
    });
  done("planner", id ? "Draft removed." : "Draft saved locally to this site. No post was scheduled externally.");
}
