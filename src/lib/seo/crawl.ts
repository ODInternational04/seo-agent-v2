import { gunzipSync } from "node:zlib";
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
    const page = u.searchParams.get("page");
    u.search = page && /^[1-9]\d{0,4}$/.test(page) ? "?page=" + page : "";
    return u;
  } catch {
    return;
  }
}

async function read(url: URL, signal: AbortSignal, limit = 1_500_000) {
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
            if (size > limit) res.destroy(Error("Size limit"));
            else chunks.push(chunk);
          });
          res.on("error", reject);
          res.on("end", () => {
            let body = Buffer.concat(chunks);
            if (body[0] === 31 && body[1] === 139) {
              try {
                body = Buffer.from(gunzipSync(body, { maxOutputLength: limit }));
              } catch {
                return reject(Error("Compression limit"));
              }
            }
            resolve({
              status: res.statusCode ?? 0,
              body: body.toString(),
              location: res.headers.location,
              robots: String(res.headers["x-robots-tag"] ?? ""),
              type: res.headers["content-type"] ?? "",
            });
          });
        },
      );
      req.on("error", reject);
      req.setTimeout(6000, () => req.destroy(Error("Timeout")));
    },
  );
}

export function parsePage(html: string, url: string, robots = "", maxLinks = 300) {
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
  ].slice(0, maxLinks);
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
export function crawler(signal: AbortSignal, full = false) {
  const policies = new Map<string, Promise<ReturnType<typeof robotsParser>>>();
  async function policy(url: URL) {
    const path = new URL("/robots.txt", url);
    let res = await read(path, signal);
    if (res.status >= 300 && res.status < 400 && res.location) {
      const to = publicUrl(res.location, path.href);
      if (to && rootHost(to.hostname) === rootHost(path.hostname)) res = await read(to, signal);
    }
    if (![200, 404, 410].includes(res.status)) throw Error("Robots unavailable");
    return robotsParser(path.href, res.status === 200 ? res.body : "");
  }
  async function visit(raw: string): Promise<Page> {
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
        return { url: url.href, status: 200, data: parsePage(res.body, url.href, res.robots, full ? 50001 : 300) };
      }
      return { url: url.href, status: 0, issue: "Check redirect destination or chain" };
    } catch {
      return { url: url.href, status: 0, issue: "Could not read page or robots.txt within crawl limits" };
    }
  }

  return Object.assign(visit, {
    async maps(home: string) {
      return (await policy(new URL(home))).getSitemaps();
    },
    async sitemap(raw: string) {
      const url = publicUrl(raw);
      if (!url) throw Error("Invalid sitemap");
      if (!policies.has(url.origin)) policies.set(url.origin, policy(url));
      if (!(await policies.get(url.origin))?.isAllowed(url.href, bot)) throw Error("Skipped by robots");
      const response = await read(url, signal, 12_000_000);
      if (response.status !== 200) throw Error("Unavailable sitemap");
      const $ = load(response.body, { xml: true });
      if (!$("sitemapindex,urlset").length) throw Error("Not a sitemap");
      return {
        maps: $("sitemap > loc")
          .toArray()
          .map((x) => $(x).text()),
        urls: $("url > loc")
          .toArray()
          .map((x) => $(x).text()),
      };
    },
  });
}

export async function publicWordpress(domain: string, products: boolean) {
  const u = publicUrl("https://" + domain);
  if (!u) throw Error("Invalid domain");
  u.pathname = products ? "/wp-json/wc/store/v1/products" : "/wp-json/wp/v2/pages";
  u.search = "?per_page=30";
  const res = await read(u, AbortSignal.timeout(12000));
  if (res.status !== 200) throw Error("Public API unavailable");
  return JSON.parse(res.body);
}
