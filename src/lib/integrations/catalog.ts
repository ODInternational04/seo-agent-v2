export const catalogue = {
  bing: {
    name: "Bing Webmaster Tools",
    fields: ["API key"],
    description: "Discover referring URLs for the top linked pages of your verified site.",
    actions: { links: "Discover backlinks" },
  },
  indexnow: {
    name: "IndexNow",
    fields: ["IndexNow key"],
    description:
      "Host the key as /{key}.txt on this domain. Submit up to 100 changed URLs, one per line. Submission does not guarantee indexing.",
    actions: { submit: "Submit selected URLs" },
  },
  dataforseo: {
    name: "DataForSEO",
    fields: ["API password", "API login", "Location code", "Language code"],
    description:
      "Use the API credentials and regional codes. Enter one keyword, competitor domain or map query. For a 3 × 3 grid enter keyword | latitude | longitude. Points are spaced by 0.01 degrees.",
    actions: {
      links: "Discover backlinks",
      volume: "Keyword volume",
      ranks: "Competitor rankings",
      grid: "Map grid · 9 tasks",
    },
  },
  magnific: {
    name: "Magnific",
    fields: ["API key", "Brand style instructions"],
    description:
      "Create a Mystic image using the saved style, brand colours and your brief. Check a task ID manually for the result URL.",
    actions: { create: "Generate image", status: "Check image task" },
  },
  wordpress: {
    name: "WordPress + WooCommerce",
    fields: [],
    description: "Read public pages or products from the selected domain. No password required.",
    actions: { pages: "Read pages", products: "Read products" },
  },
  shopify: {
    name: "Shopify",
    fields: ["Admin API token", "Shop name before .myshopify.com"],
    description: "Read pages and products through the Admin GraphQL API.",
    actions: { pages: "Read pages", products: "Read products" },
  },
  webflow: {
    name: "Webflow",
    fields: ["Site token", "Site ID"],
    description: "Read site pages or e-commerce products.",
    actions: { pages: "Read pages", products: "Read products" },
  },
  perplexity: {
    name: "Perplexity",
    fields: ["API key"],
    description: "Ask one question and check whether the answer cites this domain.",
    actions: { answer: "Ask and check citations" },
  },
  socialpilot: {
    name: "SocialPilot",
    fields: ["MCP API key"],
    description:
      "Read available account and analytics tools. Enter a listed read tool and JSON arguments, separated by |. Publishing tools are excluded.",
    actions: { tools: "List read tools", read: "Read report" },
  },
  meta: {
    name: "Meta · Facebook Pages",
    fields: ["Page access token", "Page ID"],
    description: "Page profile, follower count and engagement on recent posts.",
    actions: { social: "Read Page performance" },
  },
  linkedin: {
    name: "LinkedIn",
    fields: ["Access token", "Organization ID", "API version YYYYMM"],
    description: "Organization details and aggregate organic share performance.",
    actions: { social: "Read organization performance" },
  },
} as const;
export type Platform = keyof typeof catalogue;
export function valid(name: string): name is Platform {
  return Object.hasOwn(catalogue, name);
}
export const paid = (provider: Platform, action: string) =>
  provider === "dataforseo" || provider === "perplexity" || (provider === "magnific" && action === "create");
export const needsInput = (action: string) =>
  ["create", "status", "submit", "answer", "volume", "ranks", "grid", "read"].includes(action);
