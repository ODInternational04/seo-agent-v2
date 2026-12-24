import { publicUrl, rootHost, type crawler } from "./crawl";
export type Finding = { url: string; status: number; title: string; issues: string[] };
export type Scan = {
  domain: string;
  id: number;
  revision: number;
  queue: string[];
  maps: string[];
  checked: string[];
  rows: Finding[];
  warnings: string[];
  limit: number;
};
export const summary = (s: Scan) => ({
  id: s.id,
  revision: s.revision,
  remaining: s.maps.length + s.queue.length,
  processedMaps: s.checked.length,
  checked: s.rows.length,
  issues: s.rows.filter((r) => r.issues.length).length,
  warnings: s.warnings,
  limit: s.limit,
});
export function newScan(domain: string, seeds: string[], limit: number): Scan {
  const s: Scan = {
    domain,
    id: Date.now(),
    revision: 0,
    queue: [],
    maps: [],
    checked: [],
    rows: [],
    warnings: [],
    limit,
  };
  append(s, ["https://" + domain + "/", ...seeds], false);
  return s;
}
export function append(s: Scan, raw: string[], maps: boolean) {
  const seen = new Set(maps ? [...s.maps, ...s.checked] : [...s.queue, ...s.rows.map((r) => r.url)]);
  for (const value of raw) {
    const u = publicUrl(value, "https://" + s.domain + "/");
    if (!u || rootHost(u.hostname) !== rootHost(s.domain) || seen.has(u.href)) continue;
    if (!maps && /\.(?:pdf|png|jpg|webp|jpeg|ico|mp[34]|gif|svg|zip|woff2?|js|css|xml|gz|avif)$/i.test(u.pathname))
      continue;
    if (seen.size >= (maps ? 150 : s.limit)) {
      const w = maps
        ? "150 sitemap limit reached"
        : "URL limit reached. Start with a higher limit to include more pages.";
      if (!s.warnings.includes(w)) s.warnings.push(w);
      break;
    }
    seen.add(u.href);
    (maps ? s.maps : s.queue).push(u.href);
  }
}
export async function advance(s: Scan, visit: ReturnType<typeof crawler>, signal: AbortSignal) {
  if (!s.revision) {
    const home = "https://" + s.domain + "/";
    const declared = await visit.maps(home).catch(() => []);
    append(s, declared.length ? declared : [home + "sitemap.xml"], true);
  }
  for (let n = 0; n < 12 && !signal.aborted; n++) {
    if (s.maps.length && n < 3) {
      const url = s.maps[0];
      try {
        const result = await visit.sitemap(url);
        append(s, result.urls, false);
        append(s, result.maps, true);
      } catch {
        if (signal.aborted) break;
        s.warnings.push("Could not read sitemap " + url);
      }
      s.checked.push(url);
      s.maps.shift();
      continue;
    }
    const url = s.queue[0];
    if (!url) break;
    const { data: d, status, issue, url: final } = await visit(url);
    if (signal.aborted && !status) break;
    const issues = [
      issue,
      final !== url && "Redirect to " + final,
      d && !d.title && "Missing title",
      d && !d.description && "Missing description",
      d && d.headings !== 1 && d.headings + " H1 headings",
      d?.hidden && "Noindex",
      d && !d.canonical && "Missing canonical",
    ].filter((x): x is string => !!x);
    s.rows.push({ url, status, title: d?.title || "", issues });
    s.queue.shift();
    if (d) append(s, d.links, false);
    if (status === 429) {
      s.warnings.push("Site requested a pause. Resume later.");
      break;
    }
  }
  s.revision++;
  return s;
}
