import { NextResponse, type NextRequest } from "next/server";
import { SignJWT } from "jose";
import { currentUser, can } from "@/lib/auth";
import { currentSite } from "@/lib/sites";
import { authorizeUrl, googleConfigured, isGoogleProvider } from "@/lib/google";
import { sessionKey } from "@/lib/secrets";

/** Sends the owner to Google to grant read-only access for Search Console or GA4. */
export async function GET(req: NextRequest) {
  const provider = req.nextUrl.searchParams.get("provider") ?? "";
  const back = (msg: string) => NextResponse.redirect(new URL(`/connections?error=${encodeURIComponent(msg)}`, req.url));

  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  if (!can.manageConnections(user)) return back("Only the owner can connect platforms.");
  if (!isGoogleProvider(provider)) return back("Unknown platform.");
  if (!googleConfigured()) return back("Google sign-in is not set up yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
  const site = await currentSite();
  if (!site) return back("Add a website first.");

  // Signed, short-lived state ties the Google reply to this user, site and platform.
  const state = await new SignJWT({ uid: user.id, siteId: site.id, provider })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(sessionKey());
  return NextResponse.redirect(authorizeUrl(provider, state));
}
