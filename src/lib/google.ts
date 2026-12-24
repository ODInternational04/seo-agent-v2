import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { decrypt, encrypt } from "./secrets";
import type { Connection } from "./db/schema";

/** Platforms connected through Google OAuth in Phase 1. */
export const GOOGLE_PROVIDERS = {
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
  const tokens: Tokens = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + t.expires_in * 1000 };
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
  const next: Tokens = { access_token: t.access_token, refresh_token: tokens.refresh_token, expires_at: Date.now() + t.expires_in * 1000 };
  (await db.update(schema.connections).set({ encryptedTokens: sealTokens(next) }).where(eq(schema.connections.id, conn.id)));
  return next.access_token;
}

async function googleFetch(conn: Connection, url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken(conn)}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message ?? `Google API error ${res.status}`);
  return json;
}

export type Property = { id: string; name: string };

/** Search Console sites, or GA4 properties, that the connected Google account can read. */
export async function listProperties(conn: Connection): Promise<Property[]> {
  if (conn.provider === "gsc") {
    const json = await googleFetch(conn, "https://www.googleapis.com/webmasters/v3/sites");
    return ((json.siteEntry ?? []) as { siteUrl: string; permissionLevel: string }[])
      .filter((s) => s.permissionLevel !== "siteUnverifiedUser")
      .map((s) => ({ id: s.siteUrl, name: s.siteUrl.replace(/^sc-domain:/, "Domain: ") }));
  }
  const json = await googleFetch(conn, "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200");
  const out: Property[] = [];
  for (const acc of json.accountSummaries ?? []) {
    for (const p of acc.propertySummaries ?? []) {
      out.push({ id: String(p.property).replace("properties/", ""), name: `${p.displayName} (${acc.displayName})` });
    }
  }
  return out;
}

const isoDay = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);

/** Pulls a small real number from the platform to prove the connection works. */
export async function checkConnection(conn: Connection): Promise<string> {
  if (!conn.propertyId) throw new Error("Choose a property first.");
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
  const json = await googleFetch(conn, `https://analyticsdata.googleapis.com/v1beta/properties/${conn.propertyId}:runReport`, {
    method: "POST",
    body: JSON.stringify({
      dateRanges: [{ startDate: "28daysAgo", endDate: "yesterday" }],
      metrics: [{ name: "sessions" }, { name: "totalUsers" }, { name: "keyEvents" }],
    }),
  });
  const v = (json.rows?.[0]?.metricValues ?? []).map((m: { value: string }) => Number(m.value).toLocaleString());
  return `Last 28 days: ${v[0] ?? 0} sessions, ${v[1] ?? 0} users, ${v[2] ?? 0} key events`;
}

export async function revoke(conn: Connection) {
  if (!conn.encryptedTokens) return;
  try {
    const tokens = JSON.parse(decrypt(conn.encryptedTokens)) as Tokens;
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokens.refresh_token ?? tokens.access_token)}`, { method: "POST" });
  } catch {
    // Removing the connection locally matters more than a failed revoke call.
  }
}

export async function getConnection(siteId: number, provider: string) {
  return (await db
    .select()
    .from(schema.connections)
    .where(and(eq(schema.connections.siteId, siteId), eq(schema.connections.provider, provider))))[0];
}

export async function compareSearch(conn: Connection) {
  if (!conn.propertyId || conn.status !== "connected") throw Error("Choose a property");
  async function period(offset: number) {
    const range = { startDate: isoDay(30 + offset), endDate: isoDay(3 + offset) };
    if (conn.provider === "gsc") {
      const endpoint = "https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(conn.propertyId!) + "/searchAnalytics/query";
      const query = (dimensions: string[]) => googleFetch(conn, endpoint, {
        method: "POST", body: JSON.stringify({ ...range, dimensions, rowLimit: 20 }), signal: AbortSignal.timeout(12000)
      });
      const row = (await query([])).rows?.[0];
      if (!row) return "No data";
      const terms: { keys: string[]; position: number; impressions: number }[] = offset ? [] : (await query(["query"])).rows ?? [];
      const opportunities = terms.filter(t => t.position >= 4 && t.position <= 20).sort((a,b)=>b.impressions-a.impressions).slice(0,4);
      return [`${row.clicks} clicks · ${row.impressions} impressions · average position ${Number(row.position).toFixed(1)}`,
        ...opportunities.map(t=>`Review “${t.keys[0]}” · position ${t.position.toFixed(1)} · ${t.impressions} impressions`)].join("\n");
    }
    const reply = await googleFetch(conn, "https://analyticsdata.googleapis.com/v1beta/properties/" + encodeURIComponent(conn.propertyId!) + ":runReport", {
      method:"POST", signal: AbortSignal.timeout(12000), body: JSON.stringify({dateRanges:[range], metrics:[{name:"sessions"},{name:"totalUsers"},{name:"keyEvents"}]})
    });
    const values = reply.rows?.[0]?.metricValues;
    return values ? `${values[0].value} sessions · ${values[1].value} users · ${values[2].value} key events` : "No data";
  }
  const current = await period(0);
  return `28 days through ${isoDay(3)}\n${current}\nPrevious 28 days\n${await period(28)}`;
}

export async function inspectIndex(conn: Connection, inspectionUrl: string) {
  const data = await googleFetch(conn, "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
    method: "POST", signal: AbortSignal.timeout(12000),
    body: JSON.stringify({ siteUrl: conn.propertyId, inspectionUrl })
  });
  return data.inspectionResult?.indexStatusResult?.coverageState || "No coverage data";
}
