import type { Site } from "../db/schema";
import type { ProfileData } from "../profile-schema";
import { rootHost, publicUrl, type Page } from "./crawl";

export const names = [
  "Technical & indexing",
  "On-page & internal linking",
  "Traffic & rankings",
  "Content",
  "Local SEO",
  "AI visibility",
  "Competitor watch",
  "Social SEO",
  "Off-page & backlinks",
] as const;
export type Result = { name: string; evidence: string; lines: string[]; draft?: string };
export type Snapshot = { url: string; title: string; links: string[]; hidden: boolean };
export type Report = { results: Result[]; snapshot: Snapshot[] };
export function list(profile: ProfileData, key: string) {
  const value = profile[key];
  return Array.isArray(value)
    ? value.filter((s): s is string => typeof s === "string" && !!s.trim()).map((s) => s.trim().slice(0, 500))
    : [];
}
export function targets(site: Site, profile: ProfileData) {
  const home = "https://" + site.domain + "/";
  const own = (u: URL) => rootHost(u.hostname) === rootHost(site.domain);
  const urls = (rows: string[], internal: boolean) => [
    ...new Set(
      rows.flatMap((s) => {
        const u = publicUrl(s);
        return u && own(u) === internal ? [u.href] : [];
      }),
    ),
  ];
  return {
    pages: urls([home, ...list(profile, "priorityPages"), ...list(profile, "bestSellers")], true).slice(0, 5),
    rivals: urls(
      list(profile, "competitors").map((s) => "https://" + s.replace(/^https?:\/\//i, "").split("/")[0]),
      false,
    ).slice(0, 3),
    referrals: urls(list(profile, "referringPages"), false).slice(0, 4),
  };
}
export function report(
  site: Site,
  p: ProfileData,
  pages: Page[],
  rivals: Page[],
  refs: Page[],
  previous: Snapshot[],
  traffic: string[],
  ai: { draft?: string; answer?: string; error?: string },
  vitals: string,
): Report {
  const results: Result[] = [];
  const add = (id: number, evidence: string, lines: string[], draft?: string) =>
    results.push({ name: names[id], evidence, lines, draft });
  const current = [...pages, ...rivals].flatMap(({ url, data }) =>
    data
      ? [
          {
            url,
            title: data.title,
            links: data.links
              .filter((l) => rootHost(new URL(l).hostname) === rootHost(new URL(url).hostname))
              .slice(0, 80),
            hidden: data.hidden,
          },
        ]
      : [],
  );
  const prior = (url: string) => previous.find((x) => x.url === url);
  const good = pages.flatMap(({ url, data }) => (data ? [{ url, ...data }] : []));
  const technical: string[] = [],
    onpage: string[] = [];
  const terms = list(p, "targetKeywords").slice(0, 10);
  const topic = terms[0] || list(p, "services")[0];
  const faq = list(p, "questions").slice(0, 3);
  const home = good[0];
  for (const { data: d, url, status, issue } of pages) {
    if (!d) {
      technical.push(`${url} · ${status || "Skipped"} · ${issue}`);
      continue;
    }
    const old = prior(url);
    const flags = [
      d.hidden && "Review noindex",
      !d.canonical && "Check missing canonical",
      !d.structured && "Consider relevant JSON-LD",
      old && old.hidden !== d.hidden && "Indexing directive changed",
    ].filter(Boolean);
    technical.push(
      `${url} · HTTP ${status} · ${flags.join(" · ") || "Canonical and JSON-LD detected, no noindex seen"}`,
    );
    const edits = [
      !d.title && "Add a title",
      !d.description && "Write a meta description",
      d.headings !== 1 && `Review ${d.headings} H1 headings`,
      d.title && good.some((x) => x.url !== url && x.title === d.title) && "Differentiate duplicate title",
      old && old.title !== d.title && `Title changed from “${old.title}”`,
      good.length > 1 &&
        !good.some((x) => x.url !== url && x.links.includes(url)) &&
        "Add a contextual link from another sampled page",
    ].filter(Boolean);
    onpage.push(`${url} · ${edits.join(" · ") || "Title, description and H1 present"}`);
  }
  for (const t of terms) {
    const hits = good.filter((x) => (x.title + " " + x.h1).toLowerCase().includes(t.toLowerCase()));
    if (good.length)
      onpage.push(
        `“${t}” · ${hits.length > 1 ? "Check overlapping intent on " : ""}${hits.map((x) => x.url).join(", ") || "No exact title or H1 match in sample"}`,
      );
  }
  add(0, "HTML and HTTP checks · Google index status requires Search Console", [...technical, vitals]);
  add(
    1,
    "Sampled titles, headings and links",
    onpage.length ? onpage : ["No readable HTML. Review the crawl results."],
  );
  add(2, "Google Search Console and Analytics", traffic);
  const goal = String(p.conversionGoal || "the next step");
  const outline = topic
    ? [
        `Focus on “${topic}” for ${list(p, "customerTypes")[0] || "your customers"}.`,
        ...faq.map((q) => "Answer “" + q + "”"),
        `Explain ${list(p, "services")[0] || topic} and finish with a clear invitation for ${goal.toLowerCase()}.`,
      ]
    : ["Add a target keyword or service in Site Profile."];
  add(
    3,
    ai.draft ? "GPT-6 Luna draft · verify claims before use" : "Editorial brief from Site Profile",
    [...outline, ...(ai.error ? [ai.error] : [])],
    ai.draft,
  );
  if (site.siteTypes.includes("local")) {
    const locations = Array.isArray(p.locations) ? p.locations : [];
    const copy = good
      .map((x) => x.body)
      .join(" ")
      .toLowerCase();
    add(4, "Location details against sampled text", [
      ...(!good.length
        ? ["No readable pages. Location matching skipped."]
        : [
            good.some((x) => x.local)
              ? "Local business type found in JSON-LD."
              : "Check LocalBusiness structured data.",
          ]),
      ...(!locations.length
        ? ["Add your locations in Site Profile."]
        : locations.slice(0, 15).map((row, i) => {
            const missing = ["name", "phone", "address"].filter(
              (k) =>
                !row[k] ||
                !(k === "phone"
                  ? copy.replace(/\D/g, "").includes(row[k].replace(/\D/g, ""))
                  : copy.includes(row[k].toLowerCase())),
            );
            return `Location ${i + 1} · ${!good.length ? "Not checked" : missing.length ? "Check missing or inconsistent " + missing.join(", ") : "Name, phone and address found"}${row.gbpUrl ? "" : " · Add a Business Profile link"}`;
          })),
    ]);
  }
  const answer = ai.answer;
  add(5, answer ? "One unbranded GPT-6 Luna response · no web search" : "Question coverage in saved page sample", [
    ...(answer
      ? [
          `Domain ${answer.toLowerCase().includes(rootHost(site.domain)) ? "mentioned" : "not mentioned"} for “${topic}”. Verify any sources independently.`,
          answer,
        ]
      : [ai.error || "Select GPT-6 Luna on a manual run and add a target keyword to sample an answer."]),
    ...faq.map(
      (q) =>
        `“${q}” · ${!good.length ? "No readable pages" : good.some((x) => x.body.toLowerCase().includes(q.toLowerCase())) ? "Question found" : "Consider a direct answer on the relevant page"}`,
    ),
  ]);
  add(
    6,
    "Competitor homepages · compared with last run",
    rivals.length
      ? rivals.map(({ url, data, issue }) => {
          if (!data) return url + " · " + issue;
          const old = prior(url);
          const fresh = old
            ? data.links
                .filter((l) => rootHost(new URL(l).hostname) === rootHost(new URL(url).hostname))
                .slice(0, 80)
                .filter(
                  (l) =>
                    !old.links.includes(l) && rootHost(new URL(l).hostname) === rootHost(new URL(url).hostname),
                )
                .slice(0, 4)
            : [];
          return [
            url,
            data.title || "Untitled",
            old
              ? old.title !== data.title
                ? "Previous title: " + old.title
                : "Title unchanged"
              : "Baseline saved",
            ...fresh.map((l) => "New homepage link: " + l),
          ].join("\n");
        })
      : ["Add competitor domains in SEO inputs."],
  );
  add(
    7,
    "Share previews and social copy",
    good.length
      ? good.map(
          (x) =>
            x.url +
            " · " +
            (x.social.length ? "Add " + x.social.join(", ") : "Open Graph and Twitter card tags present"),
        )
      : ["No readable HTML for preview checks."],
    topic
      ? `${faq[0] || "Looking for " + topic + "?"} ${String(p.tagline || "Explore " + topic + " with " + site.name + ".")} ${home?.url || "https://" + site.domain}`
      : undefined,
  );
  add(
    8,
    "Submitted referring pages · HTTPS links only",
    refs.length
      ? refs.map(
          (x) =>
            x.url +
            " · " +
            (!x.data
              ? x.issue
              : x.data.links.some((l) => rootHost(new URL(l).hostname) === rootHost(site.domain))
                ? "Link found"
                : "No link in the first 300 distinct HTTPS destinations. Check with the publisher."),
        )
      : ["Add referring page URLs in SEO inputs to monitor backlinks."],
    refs.some((x) => x.data && !x.data.links.some((l) => rootHost(new URL(l).hostname) === rootHost(site.domain)))
      ? `Hello, could you review the reference to ${site.name} on your page? Our current website is https://${site.domain}/. Thank you for checking the link.`
      : undefined,
  );
  return { results, snapshot: current };
}
