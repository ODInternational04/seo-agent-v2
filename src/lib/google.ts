import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { decrypt, encrypt } from "./secrets";
import type { Connection } from "./db/schema";

/** Platforms connected through Google OAuth in Phase 1. */
export const GOOGLE_PROVIDERS = {
  gbp: {
    name: "Google Business Profile",
    scope: "https://www.googleapis.com/auth/business.manage",
    what: "Select a location to review listing details, reviews, searches, calls and visits. Google requires management permission. This app only reads data.",
  },
  merchant: {
    name: "Google Merchant Center",
    scope: "https://www.googleapis.com/auth/content",
    what: "Check product issues and local stock for a selected account. This app only reads data.",
  },
  gsc: {
    name: "Google Search Console",
    scope: "https://www.googleapis.com/auth/webmasters.readonly",
    what: "Rankings, search queries, clicks, impressions and indexing.",
  },
  ga4: {
    name: "Google Analytics 4",
    scope: "https://www.googleapis.com/auth/analytics.readonly",
    what: "Traffic, engagement and conversions by page and channel.",
  },
} as const;

export type GoogleProvider = keyof typeof GOOGLE_PROVIDERS;
export const isGoogleProvider = (p: string): p is GoogleProvider => Object.hasOwn(GOOGLE_PROVIDERS, p);

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export const redirectUri = () => `${appUrl()}/api/connections/google/callback`;

export function authorizeUrl(provider: GoogleProvider, state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: `openid email ${GOOGLE_PROVIDERS[provider].scope}`,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

type Tokens = { access_token: string; refresh_token?: string; expires_at: number };

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    signal: AbortSignal.timeout(10000),
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      ...body,
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error_description ?? json.error ?? `Google token error ${res.status}`);
  return json as { access_token: string; refresh_token?: string; expires_in: number; id_token?: string };
}

export async function exchangeCode(code: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri() });
  let email: string | null = null;
  if (t.id_token) {
    try {
      email = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString()).email ?? null;
    } catch {}
  }
  const tokens: Tokens = {
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: Date.now() + t.expires_in * 1000,
  };
  return { tokens, email };
}

export const sealTokens = (t: Tokens) => encrypt(JSON.stringify(t));

/** Returns a valid access token for a connection, refreshing and re-saving it when expired. */
async function accessToken(conn: Connection): Promise<string> {
  if (!conn.encryptedTokens) throw new Error("This connection has no stored login. Reconnect it.");
  const tokens = JSON.parse(decrypt(conn.encryptedTokens)) as Tokens;
  if (tokens.expires_at - 60_000 > Date.now()) return tokens.access_token;
  if (!tokens.refresh_token) throw new Error("Google login expired. Reconnect it.");
  const t = await tokenRequest({ refresh_token: tokens.refresh_token, grant_type: "refresh_token" });
  const next: Tokens = {
    access_token: t.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: Date.now() + t.expires_in * 1000,
  };
  await db
    .update(schema.connections)
    .set({ encryptedTokens: sealTokens(next) })
    .where(eq(schema.connections.id, conn.id));
  return next.access_token;
}

async function googleFetch(conn: Connection, url: string, init?: RequestInit) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    ...init,
    headers: {
      Authorization: `Bearer ${await accessToken(conn)}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message ?? `Google API error ${res.status}`);
  return json;
}

export type Property = { id: string; name: string };

/** Search Console sites, or GA4 properties, that the connected Google account can read. */
async function catalogue(conn: Connection, url: string, field: string) {
  const result: Record<string, string>[] = [];
  let token = "";
  do {
    const dest = new URL(url);
    if (token) dest.searchParams.set("pageToken", token);
    const page = await googleFetch(conn, dest.href);
    result.push(...(page[field] || []));
    token = page.nextPageToken;
  } while (token && result.length < 1000);
  return result;
}
export async function listProperties(conn: Connection): Promise<Property[]> {
  if (conn.provider === "gbp") {
    const accounts = await catalogue(
      conn,
      "https://mybusinessaccountmanagement.googleapis.com/v1/accounts",
      "accounts",
    );
    const out: Property[] = [];
    for (const a of accounts) {
      const locations = await catalogue(
        conn,
        "https://mybusinessbusinessinformation.googleapis.com/v1/" +
          a.name +
          "/locations?readMask=name,title,storeCode&pageSize=100",
        "locations",
      );
      for (const l of locations)
        out.push({ id: a.name + "/" + l.name, name: [a.accountName, l.title, l.storeCode || l.name].join(" · ") });
    }
    return out;
  }
  if (conn.provider === "merchant") {
    return (await catalogue(conn, "https://merchantapi.googleapis.com/accounts/v1/accounts", "accounts")).map(
      (a) => ({ id: a.name, name: a.accountName + " · " + a.name }),
    );
  }
  if (conn.provider === "gsc") {
    const json = await googleFetch(conn, "https://www.googleapis.com/webmasters/v3/sites");
    return ((json.siteEntry ?? []) as { siteUrl: string; permissionLevel: string }[])
      .filter((s) => s.permissionLevel !== "siteUnverifiedUser")
      .map((s) => ({ id: s.siteUrl, name: s.siteUrl.replace(/^sc-domain:/, "Domain: ") }));
  }
  const json = await googleFetch(
    conn,
    "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200",
  );
  const out: Property[] = [];
  for (const acc of json.accountSummaries ?? []) {
    for (const p of acc.propertySummaries ?? []) {
      out.push({
        id: String(p.property).replace("properties/", ""),
        name: `${p.displayName} (${acc.displayName})`,
      });
    }
  }
  return out;
}

const isoDay = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);

/** Pulls a small real number from the platform to prove the connection works. */
export async function checkConnection(conn: Connection): Promise<string> {
  if (!conn.propertyId) throw new Error("Choose a property first.");
  if (conn.provider === "gbp") return business(conn, conn.propertyId);
  if (conn.provider === "merchant") return merchant(conn, conn.propertyId);
  if (conn.provider === "gsc") {
    // Search Console data lags ~2-3 days, so look at the 28 days ending 3 days ago.
    const json = await googleFetch(
      conn,
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(conn.propertyId)}/searchAnalytics/query`,
      { method: "POST", body: JSON.stringify({ startDate: isoDay(30), endDate: isoDay(3), dimensions: [] }) },
    );
    const row = json.rows?.[0] ?? { clicks: 0, impressions: 0, position: 0 };
    return `Last 28 days: ${Math.round(row.clicks).toLocaleString()} clicks, ${Math.round(row.impressions).toLocaleString()} impressions, average position ${Number(row.position || 0).toFixed(1)}`;
  }
  const json = await googleFetch(
    conn,
    `https://analyticsdata.googleapis.com/v1beta/properties/${conn.propertyId}:runReport`,
    {
      method: "POST",
      body: JSON.stringify({
        dateRanges: [{ startDate: "28daysAgo", endDate: "yesterday" }],
        metrics: [{ name: "sessions" }, { name: "totalUsers" }, { name: "keyEvents" }],
      }),
    },
  );
  const v = (json.rows?.[0]?.metricValues ?? []).map((m: { value: string }) => Number(m.value).toLocaleString());
  return `Last 28 days: ${v[0] ?? 0} sessions, ${v[1] ?? 0} users, ${v[2] ?? 0} key events`;
}

export async function revoke(conn: Connection) {
  if (!conn.encryptedTokens) return;
  try {
    const tokens = JSON.parse(decrypt(conn.encryptedTokens)) as Tokens;
    await fetch(
      `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokens.refresh_token ?? tokens.access_token)}`,
      { method: "POST" },
    );
  } catch {
    // Removing the connection locally matters more than a failed revoke call.
  }
}

export async function getConnection(siteId: number, provider: string) {
  return (
    await db
      .select()
      .from(schema.connections)
      .where(and(eq(schema.connections.siteId, siteId), eq(schema.connections.provider, provider)))
  )[0];
}

export async function compareSearch(conn: Connection) {
  if (!conn.propertyId || conn.status !== "connected") throw Error("Choose a property");
  async function period(offset: number) {
    const range = { startDate: isoDay(30 + offset), endDate: isoDay(3 + offset) };
    if (conn.provider === "gsc") {
      const endpoint =
        "https://www.googleapis.com/webmasters/v3/sites/" +
        encodeURIComponent(conn.propertyId!) +
        "/searchAnalytics/query";
      const query = (dimensions: string[]) =>
        googleFetch(conn, endpoint, {
          method: "POST",
          body: JSON.stringify({ ...range, dimensions, rowLimit: 20 }),
          signal: AbortSignal.timeout(12000),
        });
      const row = (await query([])).rows?.[0];
      if (!row) return "No data";
      const terms: { keys: string[]; position: number; impressions: number }[] = offset
        ? []
        : ((await query(["query"])).rows ?? []);
      const opportunities = terms
        .filter((t) => t.position >= 4 && t.position <= 20)
        .sort((a, b) => b.impressions - a.impressions)
        .slice(0, 4);
      return [
        `${row.clicks} clicks · ${row.impressions} impressions · average position ${Number(row.position).toFixed(1)}`,
        ...opportunities.map(
          (t) => `Review “${t.keys[0]}” · position ${t.position.toFixed(1)} · ${t.impressions} impressions`,
        ),
      ].join("\n");
    }
    const reply = await googleFetch(
      conn,
      "https://analyticsdata.googleapis.com/v1beta/properties/" +
        encodeURIComponent(conn.propertyId!) +
        ":runReport",
      {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          dateRanges: [range],
          metrics: [{ name: "sessions" }, { name: "totalUsers" }, { name: "keyEvents" }],
        }),
      },
    );
    const values = reply.rows?.[0]?.metricValues;
    return values
      ? `${values[0].value} sessions · ${values[1].value} users · ${values[2].value} key events`
      : "No data";
  }
  const current = await period(0);
  return `28 days through ${isoDay(3)}\n${current}\nPrevious 28 days\n${await period(28)}`;
}

export async function inspectIndex(conn: Connection, inspectionUrl: string) {
  const data = await googleFetch(conn, "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({ siteUrl: conn.propertyId, inspectionUrl }),
  });
  return data.inspectionResult?.indexStatusResult?.coverageState || "No coverage data";
}

async function business(conn: Connection, id: string) {
  const location = id.split("/").slice(-2).join("/");
  const base = "https://businessprofileperformance.googleapis.com/v1/" + location;
  const date = (n: number) => isoDay(n).split("-").map(Number);
  const range = new URLSearchParams();
  for (const [label, n] of [
    ["startDate", 30],
    ["endDate", 3],
  ] as const) {
    date(n).forEach((v, i) => range.set("dailyRange." + label + "." + ["year", "month", "day"][i], String(v)));
  }
  for (const key of [
    "WEBSITE_CLICKS",
    "CALL_CLICKS",
    "BUSINESS_DIRECTION_REQUESTS",
    "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
    "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
  ])
    range.append("dailyMetrics", key);
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCMonth(month.getUTCMonth() - 1);
  const period = ["startMonth", "endMonth"]
    .map(
      (k) =>
        "monthlyRange." +
        k +
        ".year=" +
        month.getUTCFullYear() +
        "&monthlyRange." +
        k +
        ".month=" +
        (month.getUTCMonth() + 1),
    )
    .join("&");
  const [listing, reviews, metrics, search] = await Promise.all([
    googleFetch(
      conn,
      "https://mybusinessbusinessinformation.googleapis.com/v1/" +
        location +
        "?readMask=title,websiteUri,storefrontAddress,phoneNumbers,openInfo",
    ),
    googleFetch(conn, "https://mybusiness.googleapis.com/v4/" + id + "/reviews?pageSize=5").catch(() => null),
    googleFetch(conn, base + ":fetchMultiDailyMetricsTimeSeries?" + range).catch(() => null),
    googleFetch(conn, base + "/searchkeywords/impressions/monthly?" + period + "&pageSize=10").catch(() => null),
  ]);
  const lines = [
    listing.title,
    listing.websiteUri,
    listing.phoneNumbers?.primaryPhone,
    listing.storefrontAddress?.addressLines?.join(", "),
    listing.openInfo?.status,
    reviews
      ? `${reviews.totalReviewCount ?? 0} reviews · average ${reviews.averageRating ?? "unrated"}`
      : "Review data unavailable",
  ];
  for (const row of reviews?.reviews || []) lines.push(row.starRating + " · " + (row.comment || "").slice(0, 140));
  lines.push(metrics ? "28 days through " + isoDay(3) : "Performance data unavailable");
  for (const series of metrics?.multiDailyMetricTimeSeries || [])
    for (const m of series.dailyMetricTimeSeries || []) {
      const total = (m.timeSeries?.datedValues || []).reduce(
        (sum: number, d: { value?: string }) => sum + Number(d.value || 0),
        0,
      );
      lines.push(m.dailyMetric.replaceAll("_", " ") + " · " + total);
    }
  lines.push(search ? "Search terms last month" : "Search terms unavailable");
  for (const entry of search?.searchKeywordsCounts || [])
    lines.push(entry.searchKeyword + " · " + (entry.insightsValue?.value ?? "below threshold"));
  return lines.filter(Boolean).join("\n");
}

async function merchant(conn: Connection, id: string) {
  const base = "https://merchantapi.googleapis.com/";
  const result = await googleFetch(conn, base + "products/v1/" + id + "/products?pageSize=100");
  const products = result.products || [];
  const issues: string[] = [];
  for (const product of products)
    for (const issue of product.productStatus?.itemLevelIssues || []) {
      issues.push([product.offerId, issue.severity, issue.description || issue.code].join(" · "));
    }
  const lines = [
    `${products.length} products checked${result.nextPageToken ? " (first page)" : ""} · ${issues.length} item issues`,
    ...issues.slice(0, 20),
  ];
  for (const p of products.slice(0, 3)) {
    const stock = await googleFetch(
      conn,
      base + "inventories/v1/" + p.name + "/localInventories?pageSize=10",
    ).catch(() => null);
    lines.push(
      p.offerId +
        " · " +
        (!stock
          ? "Inventory unavailable"
          : stock.localInventories
              ?.map((x: { storeCode: string; availability: string }) => x.storeCode + " " + x.availability)
              .join(", ") || "No local inventory returned"),
    );
  }
  return lines.join("\n");
}

export async function referralURLs(conn: Connection) {
  if (conn.provider !== "ga4" || !conn.propertyId || conn.status !== "connected") throw Error("Connect GA4 first");
  const reply = await googleFetch(
    conn,
    "https://analyticsdata.googleapis.com/v1beta/properties/" + encodeURIComponent(conn.propertyId) + ":runReport",
    {
      method: "POST",
      body: JSON.stringify({
        dateRanges: [{ startDate: "90daysAgo", endDate: "yesterday" }],
        dimensions: [{ name: "pageReferrer" }],
        metrics: [{ name: "screenPageViews" }],
        limit: "500",
      }),
    },
  );
  return (reply.rows ?? []).map((r: { dimensionValues: { value: string }[] }) => r.dimensionValues[0].value);
}
