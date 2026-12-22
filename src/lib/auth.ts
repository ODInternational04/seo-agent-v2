import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { sessionKey } from "./secrets";
import type { Role, User } from "./db/schema";

const SESSION_COOKIE = "seo_session";
const SESSION_DAYS = 14;

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function startSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(sessionKey());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey());
    const uid = Number(payload.uid);
    return (await db.select().from(schema.users).where(eq(schema.users.id, uid)))[0] ?? null;
  } catch {
    return null;
  }
}

export async function hasAnyUser() {
  return Boolean((await db.select({ id: schema.users.id }).from(schema.users).limit(1))[0]);
}

/** For pages and actions: returns the signed-in user or sends them to log in. */
export async function requireUser(allowed?: Role[]): Promise<User> {
  const user = await currentUser();
  if (!user) redirect((await hasAnyUser()) ? "/login" : "/setup");
  if (allowed && !allowed.includes(user.role)) redirect("/?denied=1");
  return user;
}

export const can = {
  editProfile: (u: User) => u.role === "owner" || u.role === "reviewer",
  manageConnections: (u: User) => u.role === "owner",
  manageSites: (u: User) => u.role === "owner",
  manageTeam: (u: User) => u.role === "owner",
};
