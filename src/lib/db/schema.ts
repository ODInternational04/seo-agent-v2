import { sqliteTable, text, integer, uniqueIndex } from "drizzle-orm/sqlite-core";

export const ROLES = ["owner", "reviewer", "tech"] as const;
export type Role = (typeof ROLES)[number];

export const SITE_TYPES = ["local", "ecommerce", "international", "publisher", "programmatic"] as const;
export type SiteType = (typeof SITE_TYPES)[number];

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").$type<Role>().notNull().default("reviewer"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const sites = sqliteTable("sites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  domain: text("domain").notNull(),
  siteTypes: text("site_types", { mode: "json" }).$type<SiteType[]>().notNull().default([]),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

/** Everything the team enters on the Site Profile tab, stored as one JSON document per site. */
export const siteProfiles = sqliteTable("site_profiles", {
  siteId: integer("site_id")
    .primaryKey()
    .references(() => sites.id, { onDelete: "cascade" }),
  data: text("data", { mode: "json" }).$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  updatedBy: integer("updated_by").references(() => users.id, { onDelete: "set null" }),
});

export const CONNECTION_STATUSES = ["needs_property", "connected", "error"] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

/** One row per platform connected to a site. OAuth tokens are stored encrypted. */
export const connections = sqliteTable(
  "connections",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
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
    lastCheckedAt: integer("last_checked_at", { mode: "timestamp" }),
    lastCheckSummary: text("last_check_summary"),
    connectedAt: integer("connected_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [uniqueIndex("connections_site_provider").on(t.siteId, t.provider)],
);

export type User = typeof users.$inferSelect;
export type Site = typeof sites.$inferSelect;
export type Connection = typeof connections.$inferSelect;
