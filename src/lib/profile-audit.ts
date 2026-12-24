import type { SiteType } from "./db/schema";
import type { ProfileData } from "./profile-schema";

type Finding = { section: string; title: string; detail: string };

function host(value: string) {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
    return url.hostname.replace(/^www\./, "").replace(/\.$/, "");
  } catch {
    return "";
  }
}

// Check only the saved profile. Never request URLs entered by a user.
export function auditProfile(domain: string, types: SiteType[], data: ProfileData) {
  const findings: Finding[] = [];
  const site = host("https://" + domain);
  const own = (name: string) => name === site || name.endsWith("." + site);
  function lines(key: string): string[] {
    const values = data[key];
    return Array.isArray(values) ? values.filter((v) => typeof v === "string" && v.trim()) : [];
  }
  function checkPages(section: string, label: string, pages: string[]) {
    const invalid = pages.flatMap((page, i) => {
      const name = host(page);
      return name && own(name) ? [] : [i + 1];
    });
    if (!pages.length) findings.push({ section, title: label, detail: "Add a full URL for a page where visitors can take action." });
    else if (invalid.length) findings.push({ section, title: label, detail: `Check entries ${invalid.join(", ")}. Use full URLs on ${site} or its subdomains.` });
  }
  checkPages("seo", "Priority pages", lines("priorityPages"));
  const keywords = lines("targetKeywords").map((s) => s.trim().toLowerCase().replace(/\s+/g, " "));
  const duplicates = keywords.length - new Set(keywords).size;
  if (!keywords.length) findings.push({ section: "seo", title: "Target keywords", detail: "Add phrases customers use to find your main products or services." });
  else if (duplicates) findings.push({ section: "seo", title: "Repeated keywords", detail: `Remove ${duplicates} duplicate keyword ${duplicates === 1 ? "entry" : "entries"} to keep each search phrase distinct.` });

  const competitors = lines("competitors");
  const rivals = new Set(competitors.map((s) => host(/^https?:\/\//i.test(s) ? s : "https://" + s))
    .filter((s) => s.includes(".") && !own(s)));
  if (rivals.size < 3 || rivals.size !== competitors.length)
    findings.push({ section: "seo", title: "Competitor domains", detail: `Found ${rivals.size} distinct external domains. Include at least three and remove duplicates, invalid entries and your own site.` });

  if (types.includes("local")) {
    const locations = Array.isArray(data.locations) ? data.locations : [];
    const gaps = locations.flatMap((row, i) => {
      const missing = ["name", "phone"].filter((field) => !String(row?.[field] ?? "").trim());
      if (!row?.address?.trim() && !row?.serviceAreas?.trim()) missing.push("address or service area");
      return missing.length ? [`Location ${i + 1} needs ${missing.join(", ")}`] : [];
    });
    if (!locations.length || gaps.length) findings.push({ section: "local", title: "Local business details", detail: gaps.join(". ") || "Add your business name, phone and address or service area." });
  }
  if (types.includes("ecommerce")) checkPages("ecommerce", "Best-selling products", lines("bestSellers"));
  return findings;
}
