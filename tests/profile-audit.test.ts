import { test } from "node:test";
import assert from "node:assert/strict";
import { auditProfile } from "../src/lib/profile-audit";

const valid = {
  priorityPages: ["https://www.example.org/contact", "https://shop.example.org/"],
  competitors: ["one.com", "two.com", "three.com"],
  targetKeywords: ["local plumber"],
};

test("a complete basic profile passes without local or shop fields", () => {
  assert.deepEqual(auditProfile("example.org", [], valid), []);
});

test("rejects malformed, off-site and lookalike URLs with row numbers", () => {
  const [issue] = auditProfile("example.org", [], { ...valid,
    priorityPages: ["bad", "https://example.org/", "https://fakeexample.org/", "https://example.org.fake.com"] });
  assert.match(issue.detail, /1, 3, 4/);
});

test("normalises repeated keywords and excludes own domains and duplicate competitors", () => {
  const issues = auditProfile("example.org", [], { ...valid,
    targetKeywords: ["Blue car", "blue   CAR"],
    competitors: ["example.org", "www.one.com", "ONE.com", "shop.example.org"] });
  assert.equal(issues.length, 2);
  assert.match(issues[0].detail, /1 duplicate/);
  assert.match(issues[1].detail, /Found 1 /);
});

test("hybrid sites need both location and shop details", () => {
  assert.deepEqual(auditProfile("example.org", ["local", "ecommerce"], valid).map(i => i.section), ["local", "ecommerce"]);
  assert.deepEqual(auditProfile("example.org", ["local", "ecommerce"], {
    ...valid, locations: [{ name: "Depot", serviceAreas: "Cape Town", phone: "123" }],
    bestSellers: ["https://example.org/p"],
  }), []);
});

test("empty profile gives specific SEO tasks", () => {
  assert.equal(auditProfile("example.org", [], {}).length, 3);
});
