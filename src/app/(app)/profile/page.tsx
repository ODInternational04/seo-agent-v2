import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import clsx from "clsx";
import { Check } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { currentSite } from "@/lib/sites";
import { completeness, sectionsFor } from "@/lib/profile-schema";
import { EmptyState, Gauge, PageHeader } from "@/components/ui";
import { SectionEditor } from "./section-editor";

export default async function ProfilePage(props: PageProps<"/profile">) {
  const user = await requireUser();
  const site = await currentSite();
  if (!site) return <EmptyState title="No website yet">Add a website first, then fill in its profile.</EmptyState>;

  const profile = (await db.select({data:sql<Record<string,unknown>>`data - '_seoReports' - '_workspace'`, updatedAt:schema.siteProfiles.updatedAt, updatedBy:schema.siteProfiles.updatedBy}).from(schema.siteProfiles).where(eq(schema.siteProfiles.siteId, site.id)))[0];
  const data = profile?.data ?? {};
  const sections = sectionsFor(site.siteTypes);
  const score = completeness(site.siteTypes, data);
  const requested = (await props.searchParams).section;
  const active = sections.find((s) => s.id === requested) ?? sections[0];
  const editor = profile?.updatedBy ? (await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, profile.updatedBy)))[0] : undefined;

  return (
    <>
      <PageHeader crumb="Site Profile" title={`${site.name} profile`} />
      <p className="-mt-3 mb-6 max-w-3xl text-sm text-muted">
        Everything the agents need to write content and give advice for this website. Agents only state facts, prices and proof that appear here.
        {profile && editor && Object.keys(data).length > 0 && (
          <>
            {" "}Last updated by {editor.name} on {profile.updatedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.
          </>
        )}
      </p>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <aside className="space-y-4">
          <div className="card">
            <Gauge percent={score.percent} label="required fields filled" />
          </div>
          <nav aria-label="Profile sections" className="card space-y-1 p-3">
            {sections.map((s) => {
              const st = score.bySection.find((b) => b.id === s.id)!;
              const done = st.total === 0 ? null : st.filled === st.total;
              return (
                <Link
                  key={s.id}
                  href={`/profile?section=${s.id}`}
                  aria-current={s.id === active.id ? "page" : undefined}
                  className={clsx("flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-sm", s.id === active.id ? "bg-white font-medium shadow-sm" : "hover:bg-white/70")}
                >
                  <span className="truncate">{s.title}</span>
                  {done ? (
                    <Check className="size-4 text-green-ink" aria-label="complete" />
                  ) : st.total ? (
                    <span className="text-xs text-muted">
                      {st.filled}/{st.total}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
          {!site.siteTypes.length && (
            <p className="rounded-2xl bg-amber-soft px-4 py-3 text-xs text-amber">
              Choose a site type in <Link href="/settings" className="underline">Settings</Link> to add the Local and E-commerce sections.
            </p>
          )}
        </aside>

        <section className="card">
          <h2 className="text-xl font-medium">{active.title}</h2>
          <p className="mb-6 mt-1 text-sm text-muted">{active.intro}</p>
          <SectionEditor key={`${site.id}-${active.id}`} section={active} data={data} readOnly={!can.editProfile(user)} />
        </section>
      </div>
    </>
  );
}
