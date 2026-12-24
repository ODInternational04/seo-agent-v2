import type { SiteType } from "./db/schema";

/**
 * The Site Profile: everything the agents read before they write content or
 * recommend anything. Defined once here so the form, the completeness score
 * and (later) the agent prompts all use the same fields.
 */

export type SubField = { key: string; label: string; placeholder?: string; multiline?: boolean };

export type Field =
  | { type: "text" | "textarea" | "url"; key: string; label: string; help?: string; placeholder?: string; required?: boolean }
  | { type: "list"; key: string; label: string; help?: string; placeholder?: string; required?: boolean }
  | { type: "select"; key: string; label: string; help?: string; options: string[]; required?: boolean }
  | { type: "group"; key: string; label: string; help?: string; fields: SubField[]; addLabel: string; required?: boolean };

export type Section = {
  id: string;
  title: string;
  /** One word, for compact charts. */
  short: string;
  intro: string;
  /** Only shown when the site has every one of these types. */
  whenTypes?: SiteType[];
  fields: Field[];
};

export const PROFILE_SECTIONS: Section[] = [
  {
    id: "business",
    short: "Basics",
    title: "Business basics",
    intro: "Who the business is. Agents use this in every piece of content and in schema markup.",
    fields: [
      { type: "text", key: "businessName", label: "Business name (exactly as on Google)", required: true },
      { type: "text", key: "tagline", label: "Tagline", placeholder: "One line that sums up the business" },
      { type: "textarea", key: "description", label: "What the business does", help: "2–4 sentences, as you would explain it to a new customer.", required: true },
      { type: "text", key: "yearFounded", label: "Year founded" },
      { type: "text", key: "mainPhone", label: "Main phone", required: true },
      { type: "text", key: "mainEmail", label: "Main contact email" },
      { type: "textarea", key: "hours", label: "Opening hours", placeholder: "Mon–Fri 9:00–18:00\nSat 10:00–14:00" },
    ],
  },
  {
    id: "offer",
    short: "Offer",
    title: "Offer",
    intro: "What you sell and why people choose you. The Content agent never writes about a service that is not listed here.",
    fields: [
      { type: "list", key: "services", label: "Services or product lines", help: "One per line.", required: true },
      { type: "list", key: "usps", label: "Why customers choose you (USPs)", help: "One per line. Be specific: 'same-day repair', not 'great service'.", required: true },
      { type: "textarea", key: "pricing", label: "Pricing", help: "Prices or ranges you are happy to publish. Leave empty if prices must never be stated." },
      { type: "list", key: "guarantees", label: "Guarantees, warranties, returns" },
      { type: "textarea", key: "paymentDelivery", label: "Payment and delivery options" },
    ],
  },
  {
    id: "audience",
    short: "Buyers",
    title: "Audience",
    intro: "Who you sell to. Agents use this to pick topics and to write in the customer's words.",
    fields: [
      { type: "list", key: "customerTypes", label: "Customer types", help: "One per line, e.g. 'Homeowners in Pune with old wiring'.", required: true },
      { type: "list", key: "problems", label: "Problems customers come with", required: true },
      { type: "list", key: "questions", label: "Questions customers ask before buying", help: "These become FAQs and AI-search answers." },
      { type: "list", key: "objections", label: "Reasons people hesitate" },
    ],
  },
  {
    id: "brand",
    short: "Brand",
    title: "Brand",
    intro: "How you sound and look. Used for content and for Magnific image generation.",
    fields: [
      { type: "textarea", key: "voice", label: "Voice and tone", placeholder: "Friendly, plain English, no jargon…", required: true },
      { type: "list", key: "wordsUse", label: "Words and phrases to use" },
      { type: "list", key: "wordsAvoid", label: "Words and phrases to avoid" },
      { type: "text", key: "brandColours", label: "Brand colours", placeholder: "#3F6E8A, #8ED1A0" },
      { type: "url", key: "logoUrl", label: "Logo URL" },
      { type: "text", key: "magnificBrandKit", label: "Magnific brand kit name", help: "Optional. Connect Magnific in a later phase to use it." },
    ],
  },
  {
    id: "proof",
    short: "Proof",
    title: "Proof",
    intro: "Evidence that builds trust. Agents only quote proof that is listed here.",
    fields: [
      {
        type: "group",
        key: "testimonials",
        label: "Testimonials",
        addLabel: "Add testimonial",
        fields: [
          { key: "quote", label: "Quote", multiline: true },
          { key: "who", label: "Customer name / description" },
          { key: "source", label: "Where it was given (Google, email…)" },
        ],
      },
      { type: "list", key: "caseStudies", label: "Case studies or results (with links)" },
      { type: "list", key: "awards", label: "Awards, certifications, memberships" },
      { type: "list", key: "media", label: "Press and media mentions (with links)" },
    ],
  },
  {
    id: "people",
    short: "People",
    title: "People (E-E-A-T)",
    intro: "The real people behind the content. Google and AI search trust content with a named, qualified author.",
    fields: [
      {
        type: "group",
        key: "authors",
        label: "Authors and experts",
        addLabel: "Add person",
        required: true,
        fields: [
          { key: "name", label: "Name" },
          { key: "role", label: "Role" },
          { key: "credentials", label: "Experience and credentials", multiline: true },
          { key: "profileUrl", label: "LinkedIn or bio URL" },
        ],
      },
    ],
  },
  {
    id: "facts",
    short: "Facts",
    title: "Facts ledger",
    intro: "Facts agents may state (numbers, prices, claims), each with where it can be checked. Anything not here is never stated as fact.",
    fields: [
      {
        type: "group",
        key: "facts",
        label: "Approved facts",
        addLabel: "Add fact",
        required: true,
        fields: [
          { key: "claim", label: "Fact", placeholder: "Over 4,000 boilers serviced since 2012" },
          { key: "source", label: "Source", placeholder: "Internal CRM, checked Dec 2026" },
        ],
      },
    ],
  },
  {
    id: "seo",
    short: "SEO",
    title: "SEO inputs",
    intro: "What success means for this site.",
    fields: [
      { type: "select", key: "conversionGoal", label: "The one conversion that counts", options: ["Phone call", "Lead form", "Booking", "Online purchase", "Store visit", "Quote request", "Sign-up"], required: true },
      { type: "list", key: "targetKeywords", label: "Target keywords you already know", help: "One per line. Agents will expand this into the full keyword map.", required: true },
      { type: "list", key: "competitors", label: "Competitors (domains)", help: "3–8, one per line.", required: true },
      { type: "list", key: "priorityPages", label: "Priority pages (URLs)", help: "The pages that make money." },
      { type: "list", key: "referringPages", label: "Referring pages (HTTPS URLs)", help: "One public page per line. The backlink agent checks the first four. Query strings are removed." },
      { type: "list", key: "markets", label: "Countries / languages served" },
    ],
  },
  {
    id: "local",
    short: "Local",
    title: "Local SEO",
    intro: "Each physical location. The Local SEO agent compares these details with Google Business Profile and directories.",
    whenTypes: ["local"],
    fields: [
      { type: "text", key: "gbpPrimaryCategory", label: "Google Business Profile primary category", required: true },
      { type: "list", key: "gbpSecondaryCategories", label: "Secondary categories" },
      {
        type: "group",
        key: "locations",
        label: "Locations",
        addLabel: "Add location",
        required: true,
        fields: [
          { key: "name", label: "Location name" },
          { key: "address", label: "Address (exactly as on Google)", multiline: true },
          { key: "phone", label: "Phone" },
          { key: "hours", label: "Hours (if different)" },
          { key: "gbpUrl", label: "Google Business Profile link" },
          { key: "serviceAreas", label: "Areas served (comma-separated)" },
          { key: "pageUrl", label: "Location page on website" },
        ],
      },
      { type: "list", key: "localDirectories", label: "Directories you are already listed on" },
    ],
  },
  {
    id: "ecommerce",
    short: "Shop",
    title: "E-commerce",
    intro: "Your shop. The E-commerce module uses this for category, product and Merchant Center recommendations.",
    whenTypes: ["ecommerce"],
    fields: [
      { type: "select", key: "shopPlatform", label: "Shop platform", options: ["Shopify", "WooCommerce", "Magento / Adobe Commerce", "BigCommerce", "Custom", "Other"], required: true },
      { type: "text", key: "catalogSize", label: "Approximate number of products" },
      { type: "list", key: "topCategories", label: "Top categories (by revenue)", required: true },
      { type: "list", key: "bestSellers", label: "Best-selling products (URLs)" },
      { type: "textarea", key: "shipping", label: "Shipping regions and costs" },
      { type: "select", key: "merchantCenter", label: "Google Merchant Center", options: ["Set up and active", "Set up, has errors", "Not set up", "Not sure"] },
    ],
  },
  {
    id: "hybrid",
    short: "Hybrid",
    title: "Local + E-commerce",
    intro: "How the shop and the physical stores work together. This tells agents which keywords belong to store pages and which to category pages.",
    whenTypes: ["local", "ecommerce"],
    fields: [
      { type: "select", key: "pickup", label: "Click and collect / store pickup", options: ["Yes, all stores", "Yes, some stores", "No"], required: true },
      { type: "select", key: "localInventory", label: "Can you show stock per store?", options: ["Yes, live stock feed", "Yes, manually", "No"] },
      { type: "list", key: "inStoreOnly", label: "Products or services only available in store" },
      { type: "list", key: "onlineOnly", label: "Products only available online" },
    ],
  },
  {
    id: "tech",
    short: "Tech",
    title: "Tech and handoff",
    intro: "Who implements changes. Tech tickets and approved content packs are addressed to this team.",
    fields: [
      { type: "select", key: "cms", label: "CMS / website platform", options: ["WordPress", "Shopify", "Webflow", "Wix", "Squarespace", "Next.js / custom", "Other"], required: true },
      { type: "url", key: "stagingUrl", label: "Staging site URL" },
      {
        type: "group",
        key: "techContacts",
        label: "Tech team contacts",
        addLabel: "Add contact",
        required: true,
        fields: [
          { key: "name", label: "Name" },
          { key: "email", label: "Email" },
          { key: "handles", label: "Handles (e.g. content, schema, server)" },
        ],
      },
      { type: "select", key: "ticketFormat", label: "Preferred ticket format", options: ["Google Doc", "Word document", "PDF", "Jira CSV", "Trello / Asana CSV"] },
      { type: "textarea", key: "techNotes", label: "Anything the tech team should know", placeholder: "Release days, code freeze, what cannot be changed…" },
    ],
  },
];

export type ProfileData = Record<string, unknown>;

export function sectionsFor(types: SiteType[]): Section[] {
  return PROFILE_SECTIONS.filter((s) => !s.whenTypes || s.whenTypes.every((t) => types.includes(t)));
}

function isFilled(field: Field, value: unknown): boolean {
  if (field.type === "group") {
    return Array.isArray(value) && value.some((row) => Object.values(row as Record<string, string>).some((v) => String(v ?? "").trim()));
  }
  if (Array.isArray(value)) return value.some((v) => String(v).trim());
  return String(value ?? "").trim().length > 0;
}

export type Completeness = {
  percent: number;
  filled: number;
  total: number;
  bySection: { id: string; title: string; short: string; filled: number; total: number; missing: string[] }[];
};

/** Share of required fields that are filled, for the sections that apply to this site. */
export function completeness(types: SiteType[], data: ProfileData): Completeness {
  const bySection = sectionsFor(types).map((section) => {
    const required = section.fields.filter((f) => f.required);
    const missing = required.filter((f) => !isFilled(f, data[f.key])).map((f) => f.label);
    return { id: section.id, title: section.title, short: section.short, filled: required.length - missing.length, total: required.length, missing };
  });
  const total = bySection.reduce((n, s) => n + s.total, 0);
  const filled = bySection.reduce((n, s) => n + s.filled, 0);
  return { percent: total ? Math.round((filled / total) * 100) : 0, filled, total, bySection };
}

/** Turns submitted form values into the stored shape, keeping only known fields. */
export function cleanSectionInput(section: Section, input: Record<string, unknown>): ProfileData {
  const out: ProfileData = {};
  for (const field of section.fields) {
    const raw = input[field.key];
    if (field.type === "list") {
      const lines = Array.isArray(raw) ? raw : String(raw ?? "").split("\n");
      out[field.key] = lines.map((l) => String(l).trim()).filter(Boolean).slice(0, 200);
    } else if (field.type === "group") {
      const rows = Array.isArray(raw) ? raw : [];
      out[field.key] = rows
        .map((row) => Object.fromEntries(field.fields.map((f) => [f.key, String((row as Record<string, unknown>)?.[f.key] ?? "").trim().slice(0, 4000)])))
        .filter((row) => Object.values(row).some(Boolean))
        .slice(0, 100);
    } else if (field.type === "select") {
      const v = String(raw ?? "");
      out[field.key] = field.options.includes(v) ? v : "";
    } else {
      out[field.key] = String(raw ?? "").trim().slice(0, 8000);
    }
  }
  return out;
}
