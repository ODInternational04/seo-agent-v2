import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { currentSite } from "@/lib/sites";
import { readPart } from "@/lib/seo/storage";
import { summary } from "@/lib/seo/queue";
import { PageHeader, EmptyState } from "@/components/ui";
import { Controls } from "./control";
export const maxDuration = 90;
export default async function Crawl({ searchParams }: PageProps<"/crawl">) {
  const user = await requireUser(),
    site = await currentSite();
  if (!site) return <EmptyState title="Add a website">Choose a website to crawl.</EmptyState>;
  const data = await readPart(site.id, "crawl"),
    scan = data?.domain === site.domain ? data : undefined;
  const params = await searchParams;
  const filtered = params.issues === "1",
    rows = (scan?.rows || []).filter((r) => !filtered || r.issues.length);
  const offset = Math.max(0, Number(params.start) || 0);
  return (
    <>
      <PageHeader crumb="Site crawl" title={site.domain} />
      <Controls key={site.id} siteId={site.id} owner={user.role === "owner"} initial={scan && summary(scan)} />
      <p className="my-4 text-sm text-muted">
        Static HTML on this domain and its www alias. Query strings are removed except numbered page parameters.
        JavaScript-only links, login areas and unlinked pages outside sitemaps may be missed.
      </p>
      {scan && (
        <>
          <div className="flex flex-wrap gap-2">
            <Link className="btn-ghost" href={filtered ? "/crawl" : "/crawl?issues=1"}>
              {filtered ? "All pages" : "Issues only"}
            </Link>
            <a className="btn-slate" href={"/crawl/export?site=" + site.id}>
              Download CSV
            </a>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {rows.slice(offset, offset + 50).map((r) => (
              <li key={r.url} className="grid gap-2 py-4 text-sm md:grid-cols-[70px_1fr_1fr]">
                <b>{r.status || "Skipped"}</b>
                <div className="break-all">
                  {r.url}
                  <p className="text-muted">{r.title}</p>
                </div>
                <p className="break-words">{r.issues.join(" · ") || "No flags"}</p>
              </li>
            ))}
          </ul>
          {[offset - 50, offset + 50]
            .filter((i) => i >= 0 && i < rows.length)
            .map((i) => (
              <Link className="btn-ghost" key={i} href={`/crawl?start=${i}&issues=${filtered ? 1 : 0}`}>
                {i < offset ? "Previous" : "Next"}
              </Link>
            ))}
        </>
      )}
    </>
  );
}
