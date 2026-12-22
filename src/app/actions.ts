"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { SITE_TYPES, ROLES, type SiteType } from "@/lib/db/schema";
import { can, endSession, hashPassword, hasAnyUser, requireUser, startSession, verifyPassword } from "@/lib/auth";
import { currentSite, getSite, normalizeDomain, selectSite } from "@/lib/sites";
import { PROFILE_SECTIONS, cleanSectionInput } from "@/lib/profile-schema";
import { sessionKey } from "@/lib/secrets";
import { checkConnection, getConnection, listProperties, revoke } from "@/lib/google";

/** `values` echoes what was typed (never passwords) so forms keep their input after an error. */
export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | undefined;

function typed(form: FormData) {
  const out: Record<string, string> = {};
  for (const [k, v] of form) if (typeof v === "string" && !k.startsWith("$") && k !== "password") out[k] = v;
  return out;
}

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  password: z.string().min(10, "Use at least 10 characters for the password."),
});

/* ---------- Accounts ---------- */

export async function setupOwner(_: FormState, form: FormData): Promise<FormState> {
  if ((await hasAnyUser())) redirect("/login");
  sessionKey(); // fail before creating the account if the server has no session secret
  const parsed = credentials.extend({ name: z.string().trim().min(1, "Enter your name.") }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message, values: typed(form) };
  const { email, password, name } = parsed.data;
  const user = (await db
    .insert(schema.users)
    .values({ email, name, passwordHash: await hashPassword(password), role: "owner", createdAt: new Date() })
    .returning())[0];
  await startSession(user.id);
  redirect("/sites/new");
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const user = (await db.select().from(schema.users).where(eq(schema.users.email, email)))[0];
  if (!user || !(await verifyPassword(password, user.passwordHash))) return { error: "Email or password is incorrect.", values: typed(form) };
  await startSession(user.id);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/* ---------- Sites ---------- */

const siteInput = z.object({
  name: z.string().trim().min(1, "Enter a site name.").max(120),
  domain: z
    .string()
    .transform(normalizeDomain)
    .refine((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d), "Enter a domain like example.com."),
});

function siteTypesFrom(form: FormData): SiteType[] {
  return form.getAll("siteTypes").map(String).filter((t): t is SiteType => (SITE_TYPES as readonly string[]).includes(t));
}

export async function createSite(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!can.manageSites(user)) return { error: "Only the owner can add websites.", values: typed(form) };
  const parsed = siteInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message, values: typed(form) };
  const site = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(schema.sites)
      .values({ ...parsed.data, siteTypes: siteTypesFrom(form), createdAt: new Date() })
      .returning();
    await tx.insert(schema.siteProfiles).values({ siteId: created.id, data: {}, updatedAt: new Date(), updatedBy: user.id });
    return created;
  });
  await selectSite(site.id);
  redirect("/profile");
}

export async function updateSite(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!can.manageSites(user)) return { error: "Only the owner can change site settings.", values: typed(form) };
  const site = await currentSite();
  if (!site) return { error: "No website selected.", values: typed(form) };
  const parsed = siteInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message, values: typed(form) };
  (await db.update(schema.sites).set({ ...parsed.data, siteTypes: siteTypesFrom(form) }).where(eq(schema.sites.id, site.id)));
  revalidatePath("/", "layout");
  return { ok: "Site settings saved." };
}

export async function deleteSite(form: FormData) {
  const user = await requireUser();
  if (!can.manageSites(user)) return;
  const site = await currentSite();
  if (!site || form.get("confirm") !== site.domain) redirect("/settings?deleteError=1");
  for (const c of (await db.select().from(schema.connections).where(eq(schema.connections.siteId, site.id)))) await revoke(c);
  (await db.delete(schema.sites).where(eq(schema.sites.id, site.id)));
  redirect("/");
}

export async function switchSite(form: FormData) {
  await requireUser();
  const id = Number(form.get("siteId"));
  if (await getSite(id)) await selectSite(id);
  revalidatePath("/", "layout");
}

/* ---------- Site Profile ---------- */

export async function saveProfileSection(sectionId: string, values: Record<string, unknown>): Promise<FormState> {
  const user = await requireUser();
  if (!can.editProfile(user)) return { error: "Your role can view the profile but not edit it." };
  const site = await currentSite();
  if (!site) return { error: "No website selected." };
  const section = PROFILE_SECTIONS.find((s) => s.id === sectionId);
  if (!section) return { error: "Unknown section." };

  const existing = (await db.select().from(schema.siteProfiles).where(eq(schema.siteProfiles.siteId, site.id)))[0];
  const data = { ...(existing?.data ?? {}), ...cleanSectionInput(section, values) };
  if (existing) {
    (await db.update(schema.siteProfiles).set({ data, updatedAt: new Date(), updatedBy: user.id }).where(eq(schema.siteProfiles.siteId, site.id)));
  } else {
    (await db.insert(schema.siteProfiles).values({ siteId: site.id, data, updatedAt: new Date(), updatedBy: user.id }));
  }
  revalidatePath("/", "layout");
  return { ok: `${section.title} saved.` };
}

/* ---------- Connections ---------- */

async function ownerConnection(provider: string) {
  const user = await requireUser();
  if (!can.manageConnections(user)) throw new Error("Only the owner can manage connections.");
  const site = await currentSite();
  const conn = site ? await getConnection(site.id, provider) : undefined;
  if (!conn) throw new Error("This platform is not connected.");
  return conn;
}

export async function fetchProperties(provider: string) {
  try {
    return { properties: await listProperties(await ownerConnection(provider)) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function chooseProperty(provider: string, propertyId: string, propertyName: string): Promise<FormState> {
  try {
    const conn = await ownerConnection(provider);
    const allowed = await listProperties(conn);
    if (!allowed.some((p) => p.id === propertyId)) return { error: "That property is not available to this Google account." };
    const ready = { ...conn, propertyId, propertyName };
    let summary: string | null = null;
    let lastError: string | null = null;
    try {
      summary = await checkConnection(ready);
    } catch (e) {
      lastError = (e as Error).message;
    }
    (await db.update(schema.connections)
      .set({ propertyId, propertyName, status: lastError ? "error" : "connected", lastCheckSummary: summary, lastError, lastCheckedAt: new Date() })
      .where(eq(schema.connections.id, conn.id)));
    revalidatePath("/", "layout");
    return lastError ? { error: lastError } : { ok: summary ?? "Connected." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function testConnection(form: FormData) {
  const conn = await ownerConnection(String(form.get("provider")));
  try {
    const summary = await checkConnection(conn);
    (await db.update(schema.connections).set({ status: "connected", lastCheckSummary: summary, lastError: null, lastCheckedAt: new Date() }).where(eq(schema.connections.id, conn.id)));
  } catch (e) {
    (await db.update(schema.connections).set({ status: "error", lastError: (e as Error).message, lastCheckedAt: new Date() }).where(eq(schema.connections.id, conn.id)));
  }
  revalidatePath("/", "layout");
}

export async function disconnect(form: FormData) {
  const conn = await ownerConnection(String(form.get("provider")));
  await revoke(conn);
  (await db.delete(schema.connections).where(eq(schema.connections.id, conn.id)));
  revalidatePath("/", "layout");
}

/* ---------- Team ---------- */

export async function addTeamMember(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!can.manageTeam(user)) return { error: "Only the owner can add people.", values: typed(form) };
  const parsed = credentials
    .extend({ name: z.string().trim().min(1, "Enter a name."), role: z.enum(ROLES) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message, values: typed(form) };
  const { email, password, name, role } = parsed.data;
  if ((await db.select().from(schema.users).where(eq(schema.users.email, email)))[0]) return { error: "Someone with that email already exists.", values: typed(form) };
  (await db.insert(schema.users).values({ email, name, role, passwordHash: await hashPassword(password), createdAt: new Date() }));
  revalidatePath("/settings");
  return { ok: `${name} added. Share the email and temporary password with them directly.` };
}

export async function removeTeamMember(form: FormData) {
  const user = await requireUser();
  if (!can.manageTeam(user)) return;
  const id = Number(form.get("userId"));
  // An owner cannot remove themselves, so the workspace always keeps an owner.
  (await db.delete(schema.users).where(and(eq(schema.users.id, id), ne(schema.users.id, user.id))));
  revalidatePath("/settings");
}
