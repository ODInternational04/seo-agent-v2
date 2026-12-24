import test from "node:test";
import assert from "node:assert/strict";
import { parsePage, type crawler } from "../src/lib/seo/crawl";
import { advance, newScan, summary } from "../src/lib/seo/queue";
import { execute, externalLinks, submittedUrls, type Requester } from "../src/lib/integrations/adapters";
import { paid, valid } from "../src/lib/integrations/catalog";

const domain = "example.com",
  home = "https://example.com/";
const signal = AbortSignal.timeout(20000);
test("follow sitemap indexes, pagination and HTML with restartable deduplication", async () => {
  const urls = Array.from({ length: 27 }, (_, i) => home + "products/" + i);
  const visit: ReturnType<typeof crawler> = Object.assign(
    async (url: string) => ({
      url,
      status: 200,
      data: parsePage(
        '<title>Item</title><h1>Heading</h1><a href="/next?page=2">Next</a><a href="https://elsewhere.example/"></a><a href="/">Home</a>',
        url,
      ),
    }),
    {
      maps: async () => [home + "map.xml"],
      sitemap: async (url: string) =>
        url === home + "map.xml" ? { maps: [home + "child.xml"], urls: [] } : { maps: [], urls },
    },
  );
  let state = newScan(domain, [], 100);
  await advance(state, visit, signal);
  assert.ok(summary(state).remaining);
  state = JSON.parse(JSON.stringify(state));
  for (let i = 0; i < 6 && summary(state).remaining; i++) await advance(state, visit, signal);
  assert.equal(state.rows.length, 29);
  assert.equal(summary(state).remaining, 0);
  assert.ok(state.rows.some((r) => r.url.endsWith("next?page=2")));
  assert.ok(state.rows.every((r) => r.url.startsWith(home)));
});
test("URL budgets and blocked pages remain visible", async () => {
  const scan = newScan(domain, [home + "a", home + "b"], 2);
  const blocked = Object.assign(async (url: string) => ({ url, status: 0, issue: "Skipped by robots.txt" }), {
    maps: async () => [],
    sitemap: async () => ({ urls: [], maps: [] }),
  });
  await advance(scan, blocked, signal);
  assert.equal(scan.rows.length, 2);
  assert.equal(summary(scan).issues, 2);
  assert.match(scan.warnings[0], /limit/);
});
test("IndexNow only accepts selected site and deduplicates submitted URLs", () => {
  assert.deepEqual(submittedUrls(home + " " + home, domain), [home]);
  assert.throws(() => submittedUrls("https://else.example/", domain));
  assert.throws(() => submittedUrls(home + "?foo=bar", domain));
  assert.equal(valid("constructor"), false);
  assert.ok(paid("magnific", "create") && paid("dataforseo", "grid") && paid("perplexity", "answer"));
  assert.ok(!paid("magnific", "status"));
});
test("Bing links and GA4 imports exclude own pages and remove tracking data", async () => {
  const fixture: Requester = async (url) =>
    url.includes("GetLinkCounts")
      ? { d: { Links: [{ Url: home, Count: 2 }] } }
      : { d: { Details: [{ Url: "https://news.example/item?utm_campaign=test" }, { Url: home }] } };
  const r = await execute("bing", "links", ["fixture"], domain, "", "", fixture);
  assert.deepEqual(r.links, ["https://news.example/item"]);
  assert.deepEqual(
    externalLinks(["https://shop.example.com/a", home, "https://news.example/item"], domain),
    r.links,
  );
});
test("DataForSEO live tasks and grid positions", async () => {
  let calls = 0;
  const dfs: Requester = async (url, init) => {
    calls++;
    assert.equal(init?.method, "POST");
    return {
      tasks: [
        { status_code: 20000, result: [{ items: [{ domain, rank_group: 4, url_from: "https://news.example/" }] }] },
      ],
    };
  };
  const config = ["fixture", "test", "123", "en"];
  const res = await execute("dataforseo", "grid", config, domain, "tea | -25 | 31", "", dfs);
  assert.equal(calls, 9);
  assert.equal(res.text.match(/position 4/g)?.length, 9);
  const urls = await execute("dataforseo", "links", config, domain, "", "", dfs);
  assert.deepEqual(urls.links, ["https://news.example/"]);
});
test("Mystic uses brand instructions and returns task ID", async () => {
  const result = await execute(
    "magnific",
    "create",
    ["fixture", "minimal"],
    domain,
    "cup",
    "green",
    async (_, init) => {
      assert.match(String(init?.body), /cup. minimal. green/);
      return { data: { task_id: "t1", status: "CREATED" } };
    },
  );
  assert.match(result.text, /t1/);
});
test("CMS and social reads normalize sample data", async () => {
  const config = ["fixture", "12", "202610"];
  const shop = await execute("shopify", "products", config, domain, "", "", async () => ({
    data: { products: { nodes: [{ title: "Tea", handle: "tea" }] } },
  }));
  assert.match(shop.text, /Tea/);
  const web = await execute("webflow", "pages", config, domain, "", "", async () => ({
    pages: [{ title: "Home", slug: "home" }],
  }));
  assert.match(web.text, /Home/);
  const page = await execute("meta", "social", config, domain, "", "", async () => ({
    name: "Store",
    followers_count: 20,
    posts: { data: [] },
  }));
  assert.match(page.text, /20 followers/);
  const org = await execute("linkedin", "social", config, domain, "", "", async () => ({
    localizedName: "Office",
    elements: [{ totalShareStatistics: { clickCount: 8 } }],
  }));
  assert.match(org.text, /clickCount/);
});
test("Perplexity counts source annotations instead of text mentions", async () => {
  const ask = (url: string) =>
    execute("perplexity", "answer", ["fixture"], domain, "Tea?", "", async () => ({
      output: [{ content: [{ text: domain, annotations: [{ url }] }] }],
    }));
  assert.match((await ask(home)).text, /Domain cited/);
  assert.match((await ask("https://elsewhere.example/")).text, /No matching/);
});
