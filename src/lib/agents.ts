import type { SiteType } from "./db/schema";

/** The agent team from the plan, and the phase each one arrives in. */
export const AGENTS: { name: string; does: string; phase: number; needs: string[]; whenTypes?: SiteType[] }[] = [
  { name: "Technical & indexing", does: "Crawl, indexing, Core Web Vitals, drift monitoring, tech tickets", phase: 2, needs: ["gsc"] },
  { name: "On-page & internal linking", does: "Titles, intent match, schema, link map, cannibalisation", phase: 2, needs: ["gsc"] },
  { name: "Traffic & rankings", does: "Wins, drops and why; tracking QA", phase: 3, needs: ["gsc", "ga4"] },
  { name: "Content", does: "Keyword map, briefs, final content for review, Magnific images", phase: 3, needs: ["gsc"] },
  { name: "Local SEO", does: "GBP audit, local keywords, geo-grid map rankings, citations", phase: 4, needs: ["gsc"], whenTypes: ["local"] },
  { name: "AI visibility", does: "Citations and accuracy in ChatGPT, Perplexity, AI Overviews", phase: 4, needs: [] },
  { name: "Competitor watch", does: "New competitor pages, comparison pages", phase: 4, needs: [] },
  { name: "Social SEO", does: "Profile SEO, post drafts, repurposing", phase: 5, needs: [] },
  { name: "Off-page & backlinks", does: "Link gaps, prospects, outreach drafts, link tracking", phase: 6, needs: [] },
];
