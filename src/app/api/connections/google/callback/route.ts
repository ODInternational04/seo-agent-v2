import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { currentUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { exchangeCode, getConnection, isGoogleProvider, sealTokens } from "@/lib/google";
import { sessionKey } from "@/lib/secrets";
import { eq } from "drizzle-orm";

/** Google redirects here after the owner approves access. Saves the encrypted tokens. */
export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/connections?${q}`, req.url));
  const params = req.nextUrl.searchParams;
  if (params.get("error")) return back(`error=${encodeURIComponent("Google access was not granted.")}`);

  let state: { uid: number; siteId: number; provider: string };
  try {
    state = (await jwtVerify(params.get("state") ?? "", sessionKey())).payload as typeof state;
  } catch {
    return back(`error=${encodeURIComponent("The connection request expired. Please try again.")}`);
  }
  const user = await currentUser();
  if (!user || user.role !== "owner" || user.id !== state.uid || !isGoogleProvider(state.provider)) {
    return back(`error=${encodeURIComponent("Please sign in again and retry.")}`);
  }

  try {
    const { tokens, email } = await exchangeCode(params.get("code") ?? "");
    const existing = await getConnection(state.siteId, state.provider);
    const values = {
      status: "needs_property" as const,
      accountEmail: email,
      propertyId: null,
      propertyName: null,
      encryptedTokens: sealTokens(tokens),
      lastError: null,
      lastCheckSummary: null,
      lastCheckedAt: null,
      connectedAt: new Date(),
    };
    if (existing) {
      (await db.update(schema.connections).set(values).where(eq(schema.connections.id, existing.id)));
    } else {
      (await db.insert(schema.connections).values({ siteId: state.siteId, provider: state.provider, ...values }));
    }
    return back(`choose=${state.provider}`);
  } catch (e) {
    return back(`error=${encodeURIComponent((e as Error).message)}`);
  }
}
