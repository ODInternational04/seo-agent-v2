import type { SiteType } from "./db/schema";

export const AGENTS: { name: string; does: string; needs: string[]; whenTypes?: SiteType[] }[] = [
  { name: "Technical & indexing", does: "HTTP status, indexing directives, canonical tags and PageSpeed", needs: [] },
  { name: "On-page & internal linking", does: "Titles, keyword overlap and link gaps", needs: [] },
  { name: "Traffic & rankings", does: "28-day comparisons and search opportunities", needs: ["gsc", "ga4"] },
  { name: "Content", does: "Briefs and optional GPT-6 Luna drafts", needs: [] },
  { name: "Local SEO", does: "Location details and structured data", needs: [], whenTypes: ["local"] },
  { name: "AI visibility", does: "Question coverage and optional GPT-6 Luna sample", needs: [] },
  { name: "Competitor watch", does: "Homepage title changes and new links", needs: [] },
  { name: "Social SEO", does: "Share metadata and post drafts", needs: [] },
  { name: "Off-page & backlinks", does: "Referring page checks and outreach drafts", needs: [] },
];
