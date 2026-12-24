import { publicWordpress, publicUrl, rootHost } from "../seo/crawl";
import type { Platform } from "./catalog";
export class Notice extends Error {}
type Data = Record<string, unknown>;
type Output = { text: string; links?: string[] };
export type Requester = (url: string, init?: RequestInit) => Promise<Data>;
const asObj = (x: unknown): Data => (x && typeof x === "object" ? (x as Data) : {});
const rows = (x: unknown) => (Array.isArray(x) ? x.map(asObj) : []);
const str = (v: unknown) => String(v ?? "");
const dump = (x: unknown) => JSON.stringify(x, null, 2).slice(0, 12000);
const bearer = (token: string) => ({ Authorization: "Bearer " + token });
const post = (payload: unknown, headers: Record<string, string> = {}) => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(payload),
});
const request: Requester = async (url, init) => {
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(35000),
  });
  if (!res.ok) throw new Notice("Provider returned HTTP " + res.status + ". Check permissions, input and quota.");
  return res.json();
};
export function externalLinks(values: unknown[], domain: string) {
  return [
    ...new Set(
      values.flatMap((v) => {
        const u = publicUrl(str(v));
        return u && rootHost(u.hostname) !== rootHost(domain) && !u.hostname.endsWith("." + rootHost(domain))
          ? [u.href]
          : [];
      }),
    ),
  ].slice(0, 100);
}
export function submittedUrls(input: string, domain: string) {
  const lines = input.split(/\s+/).filter(Boolean);
  if (!lines.length || lines.length > 100) throw new Notice("Enter 1 to 100 URLs.");
  return [
    ...new Set(
      lines.map((line) => {
        const url = publicUrl(line);
        if (!url || url.hostname !== domain || url.href !== new URL(line).href)
          throw new Notice("Use full HTTPS URLs on this exact domain without tracking parameters or fragments.");
        return url.href;
      }),
    ),
  ];
}
const backlinkOutput = (links: string[], extra: string): Output => ({
  text: [links.length + " external HTTPS candidates · verify before relying on them", extra, ...links].join("\n"),
  links,
});
export async function execute(
  provider: Platform,
  action: string,
  config: string[],
  domain: string,
  input: string,
  brand: string,
  call: Requester = request,
): Promise<Output> {
  const [key, account, region, language] = config;
  const home = "https://" + domain + "/";
  if (provider === "indexnow") {
    if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) throw new Notice("Check the IndexNow key format.");
    const urlList = submittedUrls(input, domain);
    const response = await fetch("https://api.indexnow.org/indexnow", {
      ...post({ host: domain, key, keyLocation: home + key + ".txt", urlList }),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (![200, 202].includes(response.status))
      throw new Notice("IndexNow returned HTTP " + response.status + ". Check domain and key file.");
    return { text: urlList.length + " URLs submitted · HTTP " + response.status + " · indexing pending" };
  }
  if (provider === "bing") {
    const bing = async (method: string, link?: string) =>
      asObj(
        (
          await call(
            "https://ssl.bing.com/webmaster/api.svc/json/" +
              method +
              "?" +
              new URLSearchParams({ siteUrl: home, page: "0", apikey: key, ...(link ? { link } : {}) }),
          )
        ).d,
      );
    const counts = await bing("GetLinkCounts");
    const list = rows(counts.Links).slice(0, 5);
    const details = await Promise.all(list.map((l) => bing("GetUrlLinks", str(l.Url))));
    return backlinkOutput(
      externalLinks(
        details.flatMap((d) => rows(d.Details).map((x) => x.Url || x.SourceUrl || x.Link)),
        domain,
      ),
      list.map((x) => x.Url + " · " + x.Count + " links").join("\n") ||
        "No link counts returned for this property.",
    );
  }
  if (provider === "dataforseo") {
    const auth = { Authorization: "" };
    auth.Authorization = "Basic " + Buffer.from(account + ":" + key).toString("base64");
    const regionParams = { location_code: Number(region), language_code: language };
    if (!/^\d+$/.test(region) || !language) throw new Notice("Set the location and language codes.");
    const dfs = async (path: string, task: Data) => {
      const value = await call("https://api.dataforseo.com/v3/" + path, post([task], auth));
      const t = rows(value.tasks)[0];
      if (t?.status_code !== 20000)
        throw new Notice(
          "DataForSEO task " + (t?.status_code ?? value.status_code) + ". Check access and task parameters.",
        );
      return rows(t.result);
    };
    if (action === "links") {
      const [result] = await dfs("backlinks/backlinks/live", {
        target: domain,
        limit: 100,
        mode: "one_per_domain",
      });
      return backlinkOutput(
        externalLinks(
          rows(result?.items).map((i) => i.url_from),
          domain,
        ),
        "Up to 100 referring domains",
      );
    }
    if (action === "volume") {
      const values = await dfs("keywords_data/google_ads/search_volume/live", {
        ...regionParams,
        keywords: [input],
      });
      return {
        text: values
          .map(
            (x) =>
              x.keyword +
              " · monthly searches " +
              (x.search_volume ?? "unavailable") +
              " · competition " +
              (x.competition ?? "unavailable"),
          )
          .join("\n"),
      };
    }
    if (action === "ranks") {
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(input)) throw new Notice("Enter a competitor domain.");
      const [r] = await dfs("dataforseo_labs/google/ranked_keywords/live", {
        ...regionParams,
        target: input,
        limit: 30,
      });
      return {
        text: rows(r?.items)
          .map(
            (x) =>
              asObj(x.keyword_data).keyword +
              " · position " +
              asObj(asObj(x.ranked_serp_element).serp_item).rank_group,
          )
          .join("\n"),
      };
    }
    const [keyword, lat, lng] = input.split("|").map((x) => x.trim());
    const y = Number(lat),
      x = Number(lng);
    if (!keyword || !lat || !lng || !(Math.abs(y) < 85 && Math.abs(x) < 179.98))
      throw new Notice("Enter keyword | latitude | longitude.");
    const result = await Promise.all(
      Array.from({ length: 9 }, async (_, i) => {
        const point = (y + (Math.floor(i / 3) - 1) * 0.01).toFixed(5) + "," + (x + ((i % 3) - 1) * 0.01).toFixed(5);
        try {
          const [r] = await dfs("serp/google/maps/live/advanced", {
            keyword,
            language_code: language,
            location_coordinate: point + ",15z",
            depth: 20,
          });
          const hit = rows(r?.items).find((item) => rootHost(str(item.domain)) === rootHost(domain));
          return point + " · " + (hit ? "position " + hit.rank_group : "No matching domain in sample");
        } catch {
          return point + " · request failed";
        }
      }),
    );
    return { text: result.join("\n") };
  }
  if (provider === "magnific") {
    const headers = { "x-magnific-api-key": key };
    if (action === "status" && !/^[a-zA-Z0-9_-]{1,120}$/.test(input)) throw new Notice("Enter a task ID.");
    const res = await call(
      "https://api.magnific.com/v1/ai/mystic" + (action === "status" ? "/" + input : ""),
      action === "status"
        ? { headers }
        : post({ prompt: [input, account, brand].filter(Boolean).join(". ").slice(0, 1800) }, headers),
    );
    const task = asObj(res.data);
    return {
      text: [
        "Task " + task.task_id,
        task.status,
        Array.isArray(task.generated) ? task.generated.join("\n") : "",
      ].join("\n"),
    };
  }
  if (provider === "perplexity") {
    const response = await call(
      "https://api.perplexity.ai/v1/agent",
      post({ input, effort: "low", max_output_tokens: 800 }, bearer(key)),
    );
    const content = rows(response.output).flatMap((out) => rows(out.content));
    const urls = [...new Set(content.flatMap((c) => rows(c.annotations).map((a) => str(a.url))).filter(Boolean))];
    const cited = urls.some((l) => {
      const u = publicUrl(l);
      return u && rootHost(u.hostname) === rootHost(domain);
    });
    return {
      text: [cited ? "Domain cited" : "No matching citation returned", ...content.map((c) => c.text), ...urls].join(
        "\n",
      ),
    };
  }
  if (provider === "wordpress") {
    const values = await publicWordpress(domain, action === "products");
    return {
      text: rows(values)
        .map((x) => [x.name || asObj(x.title).rendered, x.link || x.permalink].join(" · "))
        .join("\n"),
    };
  }
  if (provider === "shopify") {
    if (!/^[a-z0-9-]+$/i.test(account)) throw new Notice("Use your shop name only.");
    const field = action === "products" ? "products" : "pages";
    const value = await call(
      "https://" + account + ".myshopify.com/admin/api/2026-10/graphql.json",
      post(
        { query: "{ " + field + "(first: 30) { nodes { id title handle } } }" },
        { "X-Shopify-Access-Token": key },
      ),
    );
    if (value.errors) throw new Notice("Check Shopify content and product scopes.");
    return {
      text: rows(asObj(asObj(value.data)[field]).nodes)
        .map((x) => x.title + " · " + x.handle)
        .join("\n"),
    };
  }
  if (provider === "webflow") {
    const field = action === "products" ? "products" : "pages";
    const value = await call(
      "https://api.webflow.com/v2/sites/" + encodeURIComponent(account) + "/" + field + "?limit=30",
      { headers: bearer(key) },
    );
    return {
      text: rows(value.pages || value.items)
        .map((row) => {
          const item = field === "pages" ? row : asObj(asObj(row.product).fieldData);
          return [item.title || item.name, item.slug].join(" · ");
        })
        .join("\n"),
    };
  }
  if (provider === "socialpilot") {
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
    if (!/^[a-zA-Z0-9._~-]+$/.test(key)) throw new Notice("Check the SocialPilot MCP key.");
    const client = new Client({ name: "SEO Agents", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL("https://mcp.socialpilot.co/" + key + "/mcp"), {
      requestInit: { redirect: "error" },
    });
    try {
      await client.connect(transport, { timeout: 12000 });
      const tools = (await client.listTools({}, { timeout: 12000 })).tools.filter(
        (t) =>
          t.annotations?.destructiveHint !== true &&
          /^(list|get|fetch|read)[_.-]/i.test(t.name) &&
          /(account|profile|analytic|performance|report|post|stat)/i.test(t.name) &&
          !/(create|delete|update|publish|send|schedule|write)/i.test(t.name),
      );
      if (action === "tools")
        return {
          text:
            tools.map((t) => t.name + " · " + dump(t.inputSchema)).join("\n") ||
            "No supported read tools returned.",
        };
      const name = input.split("|")[0].trim();
      if (!tools.some((t) => t.name === name)) throw new Notice("Choose a listed read-only tool.");
      const args = JSON.parse(input.includes("|") ? input.slice(input.indexOf("|") + 1) : "{}");
      const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 18000 });
      if (result.isError) throw new Notice("Read failed. Check the tool arguments.");
      return { text: dump(result.content).replaceAll(key, "[hidden]") };
    } finally {
      await client.close();
    }
  }
  if (!/^\d+$/.test(account)) throw new Notice("Use a numeric page or organization ID.");
  if (provider === "meta") {
    const fields =
      "name,followers_count,posts.limit(10){message,created_time,shares,reactions.limit(0).summary(true),comments.limit(0).summary(true)}";
    const r = await call("https://graph.facebook.com/v27.0/" + account + "?fields=" + encodeURIComponent(fields), {
      headers: bearer(key),
    });
    return {
      text: [
        r.name + " · " + r.followers_count + " followers",
        ...rows(asObj(r.posts).data).map(
          (x) =>
            str(x.message).slice(0, 110) +
            " · " +
            (asObj(asObj(x.reactions).summary).total_count ?? "–") +
            " reactions · " +
            (asObj(asObj(x.comments).summary).total_count ?? "–") +
            " comments · " +
            (asObj(x.shares).count ?? "–") +
            " shares",
        ),
      ].join("\n"),
    };
  }
  if (!/^\d{6}$/.test(region)) throw new Notice("Use a supported LinkedIn API version.");
  const linked = (path: string) =>
    call("https://api.linkedin.com/rest/" + path, {
      headers: { ...bearer(key), "LinkedIn-Version": region, "X-Restli-Protocol-Version": "2.0.0" },
    });
  const org = await linked("organizations/" + account);
  const stats = await linked(
    "organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=urn%3Ali%3Aorganization%3A" +
      account,
  );
  return { text: str(org.localizedName) + "\n" + dump(rows(stats.elements).map((r) => r.totalShareStatistics)) };
}
