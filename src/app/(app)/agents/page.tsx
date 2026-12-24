import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { currentSite } from "@/lib/sites";
import { history } from "@/lib/seo/jobs";
import { EmptyState, PageHeader, StatusPill } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { start, review } from "./actions";

export const maxDuration = 120;
const messages: Record<string, string> = {
  busy: "A report is running or just finished. Refresh in a minute.",
  changed: "The selected site changed. Review the site before trying again.",
  failed: "The report failed. Check the database and retry.",
  complete: "Report saved. Check each source for data availability.",
};

export default async function Agents(props: PageProps<"/agents">) {
  const user = await requireUser();
  const site = await currentSite();
  if (!site) return <EmptyState title="Add a website first">Each website has its own agent reports.</EmptyState>;
  const { run, notice, view } = await props.searchParams;
  const runs = await history(site.id).catch(() => null);
  const chosen = runs?.find((r) => r.id === Number(run)) ?? runs?.find((r) => r.report);
  const date = (value: string) =>
    new Date(value).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" });
  return (
    <>
      <PageHeader crumb="Agents" title={site.name + " reports"} />
      <section className="card mb-6 flex flex-wrap items-center justify-between gap-5 bg-slate-soft">
        <div className="max-w-xl">
          <h2 className="text-xl font-medium">On-demand site review</h2>
          <p className="mt-2 text-sm">
            Quick review of five public pages, three competitor homepages and four referring pages at most. Includes
            Google data when connected. The homepage URL goes to PageSpeed Insights.
          </p>
          <p className="mt-2 text-sm">
            <Link className="underline" href="/crawl">
              Crawl the full site
            </Link>{" "}
            or{" "}
            <Link className="underline" href="/connections#backlinks">
              discover backlinks
            </Link>{" "}
            separately. Reports use saved findings.
          </p>
        </div>
        {user.role === "owner" && (
          <form action={start} className="max-w-sm space-y-2">
            <input type="hidden" name="site" value={site.id} />
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="luna" /> Use paid GPT-6 Luna for this run
            </label>
            <p className="text-xs">
              Sends selected business, audience, brand and SEO inputs to OpenAI for a draft and a sample answer.
              OpenAI bills per token. Two requests per run, capped at 1,450 output tokens total.
            </p>
            <SubmitButton pendingText="Checking pages…">Run agents</SubmitButton>
          </form>
        )}
      </section>
      {typeof notice === "string" && Object.hasOwn(messages, notice) && (
        <p role="status" className="mb-4 rounded-2xl bg-surface p-4">
          {messages[notice]}
        </p>
      )}
      {!runs ? (
        <p role="alert">Report storage unavailable. Check database access.</p>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="card grid gap-2">
            <h2 className="font-medium">Recent runs · UTC</h2>
            {runs.length === 0 && <p className="text-sm text-muted">No reports yet</p>}
            {runs.map((row) => (
              <Link
                key={row.id}
                href={`/agents?run=${row.id}`}
                aria-current={chosen?.id === row.id ? "page" : undefined}
                className={
                  "rounded-2xl p-3 text-sm " + (chosen?.id === row.id ? "bg-slate text-white" : "bg-white")
                }
              >
                {date(row.started)}
                <span className="block text-xs capitalize">
                  {row.source} · {row.status}
                </span>
              </Link>
            ))}
            <Link className="mt-3 text-sm underline" href="/connections">
              Manage data sources
            </Link>
          </aside>
          <section className="min-w-0 space-y-4">
            {!chosen?.report ? (
              <EmptyState title={chosen ? "Report " + chosen.status : "Your first report"}>
                The owner can start a run above. Refresh to see new reports.
              </EmptyState>
            ) : (
              <>
                <nav className="flex flex-wrap gap-2" aria-label="Report filters">
                  {["All", "Drafts", "Technical", "Approved"].map((label) => (
                    <Link
                      key={label}
                      href={`/agents?run=${chosen.id}&view=${label}`}
                      className={(view || "All") === label ? "btn-slate" : "btn-ghost"}
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
                {chosen.report.results.map((item, i) => {
                  const state = chosen.decisions[i] || "Open";
                  if (
                    (view === "Drafts" && !item.draft) ||
                    (view === "Technical" && i > 1) ||
                    (view === "Approved" && state !== "Approved")
                  )
                    return null;
                  return (
                    <article className="card min-w-0 [overflow-wrap:anywhere]" key={item.name}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-xl font-medium">{item.name}</h2>
                        <StatusPill tone={state === "Approved" ? "done" : state === "Open" ? "info" : "waiting"}>
                          {state}
                        </StatusPill>
                      </div>
                      <p className="mb-4 text-sm text-muted">{item.evidence}</p>
                      <ul className="divide-y divide-line rounded-2xl bg-white px-4 text-sm">
                        {item.lines.map((line, j) => (
                          <li className="whitespace-pre-wrap py-3" key={j}>
                            {line}
                          </li>
                        ))}
                      </ul>
                      {item.draft && (
                        <div className="mt-4 whitespace-pre-wrap rounded-2xl bg-white p-4 text-sm">
                          <strong className="mb-2 block">Draft for review</strong>
                          {item.draft}
                        </div>
                      )}
                      {user.role !== "tech" && (
                        <form action={review} className="mt-4 flex flex-wrap gap-2">
                          <input type="hidden" name="site" value={site.id} />
                          <input type="hidden" name="id" value={chosen.id} />
                          <input type="hidden" name="idx" value={i} />
                          {["Approved", "Needs work", "Open"]
                            .filter((d) => d !== state)
                            .map((d) => (
                              <button
                                key={d}
                                name="decision"
                                value={d}
                                className={d === "Approved" ? "btn-green" : "btn-ghost"}
                              >
                                {d === "Approved" ? "Approve" : d === "Open" ? "Reopen" : d}
                              </button>
                            ))}
                        </form>
                      )}
                    </article>
                  );
                })}
                {view === "Approved" && !Object.values(chosen.decisions).includes("Approved") && (
                  <p>No approved items in this run.</p>
                )}
                {view === "Drafts" && !chosen.report.results.some((item) => item.draft) && (
                  <p>No drafts yet. Add a target keyword and run again.</p>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
