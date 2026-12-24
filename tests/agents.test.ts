import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePage, publicUrl } from "../src/lib/seo/crawl";
import { report, targets } from "../src/lib/seo/report";
import type { Site } from "../src/lib/db/schema";
import { AGENTS } from "../src/lib/agents";

const site: Site = {
  id: 1,
  createdAt: new Date(),
  domain: "shop.example",
  name: "Store",
  siteTypes: ["local", "ecommerce"],
};
const profile = {
  targetKeywords: ["Tea"],
  questions: ["Which tea?"],
  locations: [{ name: "Tea Bar", address: "Main Rd", phone: "123" }],
};
const page = {
  url: "https://shop.example/",
  status: 200,
  data: parsePage(
    '<title>Tea</title><meta name="robots" content="noindex"><h1>Tea</h1>Tea Bar Main Rd 123<a href="/new">New</a>',
    "https://shop.example/",
  ),
};

test("page checks include robots, metadata and relative links", () => {
  assert.equal(page.data.hidden, true);
  assert.deepEqual(page.data.links, ["https://shop.example/new"]);
  assert.ok(page.data.social.includes("og:image"));
});
test("crawl scope and URL limits", () => {
  assert.equal(publicUrl("http://example.com"), undefined);
  assert.equal(publicUrl("https://127.0.0.1"), undefined);
  assert.equal(publicUrl("https://example.com:9999"), undefined);
  const result = targets(site, {
    priorityPages: ["https://other.example/", "https://shop.example/a?t=1#top"],
    competitors: ["shop.example", "other.example"],
    referringPages: ["https://press.example/article"],
  });
  assert.deepEqual(result.pages, ["https://shop.example/", "https://shop.example/a"]);
  assert.deepEqual(result.rivals, ["https://other.example/"]);
  assert.deepEqual(result.referrals, ["https://press.example/article"]);
});
test("all nine agents and review drafts use supplied evidence", () => {
  const rival = {
    url: "https://other.example/",
    status: 200,
    data: parsePage('<title>Brand</title><a href="/sale">Sale</a>', "https://other.example/"),
  };
  const { results, snapshot } = report(
    site,
    profile,
    [page],
    [rival],
    [page],
    [{ url: rival.url, title: "Old", links: [], hidden: false }],
    ["Analytics unavailable"],
    { draft: "Test draft", answer: "Visit shop.example" },
    "No field data",
  );
  assert.deepEqual(
    results.map((x) => x.name),
    AGENTS.map((x) => x.name),
  );
  assert.match(results[0].lines.join(" "), /noindex/);
  assert.match(results[4].lines.join(" "), /address found/);
  assert.match(results[5].lines[0], /Domain mentioned/);
  assert.match(results[6].lines[0], /New homepage link/);
  assert.match(results[8].lines[0], /Link found/);
  assert.equal(results[3].draft, "Test draft");
  assert.ok(!JSON.stringify(snapshot).includes("Main Rd"));
});
test("nonlocal site skips local agent and failed crawl does not invent metrics", () => {
  const { results } = report(
    { ...site, siteTypes: [] },
    {},
    [{ url: page.url, status: 0, issue: "Skipped" }],
    [],
    [],
    [],
    ["Connect a property"],
    {},
    "Unavailable",
  );
  assert.equal(results.length, 8);
  assert.match(results[1].lines[0], /No readable/);
  assert.ok(results.every((r) => r.lines.length));
  assert.equal(results[3].draft, undefined);
});
