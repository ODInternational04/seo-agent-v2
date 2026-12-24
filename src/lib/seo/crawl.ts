import { lookup } from "node:dns/promises";
import { get } from "node:https";
import ipaddr from "ipaddr.js";
import robotsParser from "robots-parser";
import { load } from "cheerio";

const bot = "SeoProfileBot";
export function publicUrl(raw: string, base?: string) {
  try {
    const u = new URL(raw, base);
    if (
      u.protocol !== "https:" ||
      u.port ||
      u.username ||
      u.password ||
      !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(u.hostname) ||
      u.href.length > 1000
    )
      return;
    u.hash = "";
    u.search = "";
    return u;
  } catch {
    return;
  }
}

async function read(url: URL, signal: AbortSignal) {
  const { address } = await lookup(url.hostname, { family: 4 });
  if (signal.aborted || ipaddr.parse(address).range() !== "unicast") throw Error("Unavailable address");
  // Pin the checked address while keeping the original TLS hostname.
  return new Promise<{ status: number; body: string; location?: string; robots: string; type: string }>(
    (resolve, reject) => {
      const req = get(
        url,
        {
          signal,
          agent: false,
          family: 4,
          lookup: (_, __, cb) => cb(null, address, 4),
          headers: { "User-Agent": bot + "/1.0", "Accept-Encoding": "identity" },
        },
        (res) => {
          const chunks: Buffer[] = [];
          let size = 0;
          res.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > 1_500_000) res.destroy(Error("Size limit"));
            else chunks.push(chunk);
          });
          res.on("error", reject);
          res.on("end", () =>
            resolve({
              status: res.statusCode ?? 0,
              body: Buffer.concat(chunks).toString(),
              location: res.headers.location,
              robots: String(res.headers["x-robots-tag"] ?? ""),
              type: res.headers["content-type"] ?? "",
            }),
          );
        },
      );
      req.on("error", reject);
      req.setTimeout(6000, () => req.destroy(Error("Timeout")));
    },
  );
}

export function parsePage(html: string, url: string, robots = "") {
  const $ = load(html);
  const meta = (name: string) =>
    $(`meta[name="${name}" i],meta[property="${name}" i]`).first().attr("content")?.trim() ?? "";
  const text = (s: string) => $(s).first().text().replace(/\s+/g, " ").trim().slice(0, 250);
  const links = [
    ...new Set(
      $("a[href]")
        .toArray()
        .map((a) => publicUrl($(a).attr("href")!, url)?.href)
        .filter((x): x is string => !!x),
    ),
  ].slice(0, 300);
  const result = {
    title: text("title"),
    h1: text("h1"),
    headings: $("h1").length,
    description: meta("description").slice(0, 300),
    canonical: $('link[rel="canonical"]').first().attr("href") || "",
    hidden: /\b(noindex|none)\b/i.test(robots + " " + meta("robots") + " " + meta("googlebot")),
    structured: $('script[type="application/ld+json"]').length > 0,
    local: /LocalBusiness|Store|Restaurant|ProfessionalService/i.test(
      $('script[type="application/ld+json"]').text(),
    ),
    social: ["og:title", "og:description", "og:image", "twitter:card"].filter((k) => !meta(k)),
    links,
  };
  $("script,style,noscript").remove();
  return { ...result, body: $("body").text().replace(/\s+/g, " ").slice(0, 60000) };
}
export type Page = { url: string; status: number; issue?: string; data?: ReturnType<typeof parsePage> };
export const rootHost = (host: string) => host.toLowerCase().replace(/^www\./, "");
export function crawler(signal: AbortSignal) {
  const policies = new Map<string, Promise<ReturnType<typeof robotsParser>>>();
  async function policy(url: URL) {
    const path = new URL("/robots.txt", url);
    const res = await read(path, signal);
    if (![200, 404, 410].includes(res.status)) throw Error("Robots unavailable");
    return robotsParser(path.href, res.status === 200 ? res.body : "");
  }
  return async function visit(raw: string): Promise<Page> {
    let url = publicUrl(raw);
    if (!url) return { url: "Invalid URL", status: 0, issue: "Use a public HTTPS URL." };
    try {
      for (let step = 0; step < 4; step++) {
        if (!policies.has(url.origin)) policies.set(url.origin, policy(url));
        const rules = await policies.get(url.origin);
        if (!rules?.isAllowed(url.href, bot)) return { url: url.href, status: 0, issue: "Skipped by robots.txt" };
        const res = await read(url, signal);
        if (res.status >= 300 && res.status < 400 && res.location) {
          const next = publicUrl(res.location, url.href);
          if (!next || rootHost(next.hostname) !== rootHost(url.hostname)) break;
          url = next;
          continue;
        }
        if (res.status !== 200 || !res.type.includes("text/html"))
          return { url: url.href, status: res.status, issue: "Check HTTP status and content type" };
        return { url: url.href, status: 200, data: parsePage(res.body, url.href, res.robots) };
      }
      return { url: url.href, status: 0, issue: "Check redirect destination or chain" };
    } catch {
      return { url: url.href, status: 0, issue: "Could not read page or robots.txt within crawl limits" };
    }
  };
}
