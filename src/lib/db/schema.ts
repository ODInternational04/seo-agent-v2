import { pgSchema, text, integer, serial, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";

const seoSchema = pgSchema("seo_agent");

export const ROLES = ["owner", "reviewer", "tech"] as const;
export type Role = (typeof ROLES)[number];

export const SITE_TYPES = ["local", "ecommerce", "international", "publisher", "programmatic"] as const;
export type SiteType = (typeof SITE_TYPES)[number];

export const users = seoSchema.table("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").$type<Role>().notNull().default("reviewer"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const sites = seoSchema.table("sites", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  domain: text("domain").notNull(),
  siteTypes: jsonb("site_types").$type<SiteType[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

/** Everything the team enters on the Site Profile tab, stored as one JSON document per site. */
export const siteProfiles = seoSchema.table("site_profiles", {
  siteId: integer("site_id")
    .primaryKey()
    .references(() => sites.id, { onDelete: "cascade" }),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  updatedBy: integer("updated_by").references(() => users.id, { onDelete: "set null" }),
});

export const CONNECTION_STATUSES = ["needs_property", "connected", "error"] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

/** One row per platform connected to a site. OAuth tokens are stored encrypted. */
export const connections = seoSchema.table(
  "connections",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    status: text("status").$type<ConnectionStatus>().notNull(),
    accountEmail: text("account_email"),
    propertyId: text("property_id"),
    propertyName: text("property_name"),
    encryptedTokens: text("encrypted_tokens"),
    lastError: text("last_error"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastCheckSummary: text("last_check_summary"),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("connections_site_provider").on(t.siteId, t.provider)],
);

export type User = typeof users.$inferSelect;
export type Site = typeof sites.$inferSelect;
export type Connection = typeof connections.$inferSelect;
