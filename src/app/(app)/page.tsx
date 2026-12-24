import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { ArrowRight, BarChart3, Globe2, Search, ShieldCheck, Users } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { currentSite } from "@/lib/sites";
import { completeness } from "@/lib/profile-schema";
import { AGENTS } from "@/lib/agents";
import { auditProfile } from "@/lib/profile-audit";
import { googleConfigured, GOOGLE_PROVIDERS } from "@/lib/google";
import { DotColumns, EmptyState, Gauge, PageHeader, StatusPill } from "@/components/ui";
import type { ReactNode } from "react";

const TYPE_LABEL: Record<string, string> = { local: "Local", ecommerce: "E-commerce", international: "International", publisher: "Publisher", programmatic: "Programmatic" };

export default async function Dashboard(props: PageProps<"/">) {
  const user = await requireUser();
  const site = await currentSite();
  const denied = (await props.searchParams).denied;

  if (!site) {
    return (
      <EmptyState
        title="Add your first website"
        action={can.manageSites(user) ? <Link href="/sites/new" className="btn-green">Add website</Link> : undefined}
      >
        {can.manageSites(user) ? "Each website gets its own Site Profile, connections and agent reports. Switch between them from the top bar." : "Ask the owner to add a website."}
      </EmptyState>
    );
  }

  const profile = (await db.select({data:sql<Record<string,unknown>>`data - '_seoReports' - '_workspace'`, updatedAt:schema.siteProfiles.updatedAt, updatedBy:schema.siteProfiles.updatedBy}).from(schema.siteProfiles).where(eq(schema.siteProfiles.siteId, site.id)))[0];
  const score = completeness(site.siteTypes, profile?.data ?? {});
  const findings = auditProfile(site.domain, site.siteTypes, profile?.data ?? {});
  const configured = googleConfigured();
  const conns = (await db.select().from(schema.connections).where(eq(schema.connections.siteId, site.id)));
  const conn = (p: string) => conns.find((c) => c.provider === p);
  const googleLive = configured ? (["gsc", "ga4"] as const).filter((p) => conn(p)?.status === "connected").length : 0;
  const teamCount = (await db.select({ id: schema.users.id }).from(schema.users)).length;

  const connTone = (p: string) => {
    const c = conn(p);
    if (!configured) return { tone: "waiting" as const, text: "Setup needed" };
    if (!c) return { tone: "waiting" as const, text: "Not connected" };
    if (c.status === "connected") return { tone: "done" as const, text: "Done" };
    if (c.status === "error") return { tone: "failed" as const, text: "Failed" };
    return { tone: "waiting" as const, text: "Pick property" };
  };

  const checklist: { icon: ReactNode; title: string; detail: string; tone: "done" | "waiting" | "failed"; text: string; href: string }[] = [
    { icon: <Globe2 className="size-4" />, title: "Website added", detail: site.domain, tone: "done", text: "Done", href: "/settings" },
    {
      icon: <ShieldCheck className="size-4" />,
      title: "Site type chosen",
      detail: site.siteTypes.length ? site.siteTypes.map((t) => TYPE_LABEL[t]).join(" + ") : "Local, E-commerce…",
      tone: site.siteTypes.length ? "done" : "waiting",
      text: site.siteTypes.length ? "Done" : "Waiting",
      href: "/settings",
    },
    {
      icon: <BarChart3 className="size-4" />,
      title: "Site Profile",
      detail: `${score.percent}% of required fields`,
      tone: score.percent >= 80 ? "done" : "waiting",
      text: score.percent >= 80 ? "Done" : "Waiting",
      href: "/profile",
    },
    ...(["gsc", "ga4"] as const).map((p) => ({
      icon: <Search className="size-4" />,
      title: GOOGLE_PROVIDERS[p].name,
      detail: conn(p)?.propertyName ?? "Read-only access",
      ...(() => {
        const t = connTone(p);
        return { tone: t.tone, text: t.text };
      })(),
      href: "/connections",
    })),
    {
      icon: <Users className="size-4" />,
      title: "Team invited",
      detail: "Content reviewer and tech team",
      tone: teamCount > 1 ? "done" : "waiting",
      text: teamCount > 1 ? "Done" : "Waiting",
      href: "/settings#team",
    },
  ];
  const ready = checklist.filter((c) => c.tone === "done").length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0">
        <PageHeader
          crumb="Dashboard"
          title={`Hello, ${user.name.split(" ")[0]}`}
          actions={
            <>
              {can.editProfile(user) && (
                <Link href="/profile" className="btn-green">
                  {score.percent === 100 ? "Edit Site Profile" : "Complete Site Profile"}
                </Link>
              )}
            </>
          }
        />
        {denied && <p className="mb-4 rounded-2xl bg-amber-soft px-4 py-2 text-sm text-amber">Your role does not have access to that page.</p>}

        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div className="card flex flex-col justify-between bg-slate-soft">
            <div>
              <p className="text-xs text-muted">Current website</p>
              <h2 className="mt-1 text-2xl font-medium leading-tight">{site.name}</h2>
              <a href={`https://${site.domain}`} target="_blank" rel="noreferrer" className="text-sm text-slate underline-offset-2 hover:underline">
                {site.domain}
              </a>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {site.siteTypes.length ? (
                site.siteTypes.map((t) => (
                  <span key={t} className="rounded-full bg-ink px-3 py-1 text-xs text-white">
                    {TYPE_LABEL[t]}
                  </span>
                ))
              ) : (
                <span className="rounded-full bg-white px-3 py-1 text-xs text-muted">No site type yet</span>
              )}
            </div>
          </div>

          <div className="card grid min-w-0 gap-6 md:grid-cols-[minmax(0,1fr)_200px]">
            <div className="min-w-0">
              <div className="flex items-baseline gap-3">
                <span className="text-5xl font-medium tracking-tight">{score.filled}</span>
                <span className="text-muted">/ {score.total} required fields</span>
              </div>
              <p className="mb-5 text-xs text-muted">Site Profile, by section. Agents read this before writing anything.</p>
              <DotColumns items={score.bySection.map((s) => ({ label: s.short, title: s.title, filled: s.filled, total: s.total }))} />
            </div>
            <div className="flex flex-col gap-3">
              <div className="rounded-3xl bg-slate p-4 text-white">
                <div className="text-xs opacity-80">Google data</div>
                <div className="text-4xl font-medium">{googleLive}/2</div>
                <div className="text-xs opacity-80">platforms connected</div>
              </div>
              <div className="rounded-3xl border-2 border-slate bg-white p-4">
                <div className="text-4xl font-medium">
                  {ready}/{checklist.length}
                </div>
                <div className="text-xs text-muted">setup steps done</div>
              </div>
            </div>
          </div>
        </div>

        <section className="card mt-4" aria-labelledby="audit-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="audit-title" className="text-xl font-medium">SEO profile audit</h2>
            <StatusPill tone={findings.length ? "waiting" : "done"}>
              {findings.length ? `${findings.length} to review` : "Checks passed"}
            </StatusPill>
          </div>
          <p className="mt-1 text-sm text-muted">Checks saved profile details each time you open this dashboard. No pages are crawled.</p>
          {findings.length > 0 && (
            <ul className="mt-4 grid gap-2">
              {findings.map(({ section, title, detail }) => (
                <li key={title}>
                  <Link href={`/profile?section=${section}`} className="flex items-center justify-between gap-3 rounded-3xl bg-white px-4 py-3 text-sm hover:underline">
                    <span><strong className="block font-medium">{title}</strong><span className="text-muted">{detail}</span></span>
                    <ArrowRight aria-hidden className="size-4 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="card">
            <h2 className="mb-1 text-xs text-muted">Profile completeness</h2>
            <p className="mb-4 text-xl font-medium">Required fields</p>
            <Gauge percent={score.percent} label="required fields filled" />
            <ul className="mt-5 space-y-2 text-sm">
              {score.bySection
                .filter((s) => s.missing.length)
                .slice(0, 3)
                .map((s) => (
                  <li key={s.id} className="flex justify-between gap-3">
                    <span>{s.title}</span>
                    <span className="text-muted">{s.missing.length} missing</span>
                  </li>
                ))}
            </ul>
          </div>

          <div className="card">
            <h2 className="mb-1 text-xs text-muted">Google data</h2>
            <p className="mb-4 text-xl font-medium">Latest connection checks</p>
            <div className="space-y-3">
              {(["gsc", "ga4"] as const).map((p) => {
                const c = conn(p);
                return (
                  <div key={p} className="rounded-3xl bg-white p-4">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{GOOGLE_PROVIDERS[p].name}</span>
                      <StatusPill tone={connTone(p).tone}>{connTone(p).text}</StatusPill>
                    </div>
                    <p className="text-sm text-muted">
                      {!configured ? "Google access needs to be configured in Vercel." : c?.status === "connected" ? c.lastCheckSummary : c?.status === "error" ? c.lastError : "Connect to see real numbers here."}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="card mt-4">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xs text-muted">Agent team</h2>
              <p className="text-xl font-medium">Reports for {site.name}</p>
            </div>
            <Link className="btn-green" href="/agents">Open agents</Link>
          </div>
          <ul className="grid gap-2 md:grid-cols-2">
            {AGENTS.map((a) => {
              const off = a.whenTypes && !a.whenTypes.every((t) => site.siteTypes.includes(t));
              const missing = a.needs.filter((p) => !configured || conn(p)?.status !== "connected");
              return (
                <li key={a.name} className="flex items-center justify-between gap-3 rounded-3xl bg-white px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{a.name}</div>
                    <div className="truncate text-xs text-muted">{a.does}</div>
                  </div>
                  {off ? (
                    <StatusPill tone="later">Not for this site type</StatusPill>
                  ) : missing.length ? (
                    <StatusPill tone="waiting">Needs {missing.map((m) => m.toUpperCase()).join(" + ")}</StatusPill>
                  ) : (
                    <StatusPill tone="info">Available</StatusPill>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <aside className="min-w-0 self-start rounded-[28px] bg-surface p-5">
        <p className="text-xs text-muted">Getting started</p>
        <h2 className="mb-4 text-xl font-medium">Setup checklist</h2>
        <ul className="space-y-2">
          {checklist.map((item) => (
            <li key={item.title}>
              <Link href={item.href} className="flex items-center gap-3 rounded-3xl px-3 py-2.5 transition hover:bg-white">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-slate">{item.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="block truncate text-xs text-muted">{item.detail}</span>
                </span>
                <StatusPill tone={item.tone}>{item.text}</StatusPill>
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-5 rounded-[28px] bg-slate p-5 text-white">
          <p className="text-xs opacity-80">On-demand site review</p>
          <p className="mt-1 text-lg font-medium leading-snug">Review agent reports</p>
          <p className="mt-2 text-sm opacity-80">Review recommendations and drafts before handing work to your team.</p>
          <div className="mt-4 flex items-center justify-between rounded-full bg-white/15 px-4 py-2 text-sm">
            <span>Setup</span>
            <span className="text-2xl font-medium">{Math.round((ready / checklist.length) * 100)}%</span>
          </div>
          <Link href="/agents" className="mt-3 inline-flex items-center gap-1 text-sm underline-offset-2 hover:underline">
            See reports <ArrowRight className="size-4" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
