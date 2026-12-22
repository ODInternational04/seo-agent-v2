import { asc } from "drizzle-orm";
import { requireUser, can } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { currentSite } from "@/lib/sites";
import { deleteSite, removeTeamMember, updateSite } from "@/app/actions";
import { SiteForm } from "@/components/site-form";
import { Avatar, EmptyState, PageHeader, StatusPill } from "@/components/ui";
import { TeamForm } from "./team-form";

const ROLE = { owner: "Owner", reviewer: "Content reviewer", tech: "Tech team" } as const;

export default async function SettingsPage(props: PageProps<"/settings">) {
  const user = await requireUser();
  const site = await currentSite();
  const owner = can.manageSites(user);
  const team = (await db.select().from(schema.users).orderBy(asc(schema.users.createdAt)));
  const deleteError = (await props.searchParams).deleteError;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader crumb="Settings" title="Settings" />

      {site ? (
        <section className="card">
          <h2 className="mb-4 text-xl font-medium">Website: {site.name}</h2>
          <SiteForm key={site.id} action={updateSite} initial={site} submitLabel="Save site settings" disabled={!owner} />
        </section>
      ) : (
        <EmptyState title="No website yet">Add a website from the dashboard.</EmptyState>
      )}

      <section id="team" className="card">
        <h2 className="mb-1 text-xl font-medium">Team</h2>
        <p className="mb-4 text-sm text-muted">People who can sign in. Roles apply to every website in this workspace.</p>
        <ul className="mb-6 space-y-2">
          {team.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-3xl bg-white px-4 py-3">
              <Avatar name={m.name} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {m.name} {m.id === user.id && <span className="text-muted">(you)</span>}
                </div>
                <div className="truncate text-xs text-muted">{m.email}</div>
              </div>
              <StatusPill tone={m.role === "owner" ? "info" : "later"}>{ROLE[m.role]}</StatusPill>
              {owner && m.id !== user.id && (
                <form action={removeTeamMember}>
                  <input type="hidden" name="userId" value={m.id} />
                  <button className="text-xs text-red hover:underline">Remove</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {owner && <TeamForm />}
      </section>

      {site && owner && (
        <section className="rounded-[28px] border border-red/30 p-6">
          <h2 className="text-xl font-medium text-red">Delete this website</h2>
          <p className="mb-4 mt-1 text-sm text-muted">
            Removes {site.domain}, its Site Profile and its connections from this app, and revokes the Google access it was given. Nothing on the website itself changes.
          </p>
          <form action={deleteSite} className="flex flex-wrap items-end gap-3">
            <div>
              <label className="label" htmlFor="confirm">Type {site.domain} to confirm</label>
              <input className="field" id="confirm" name="confirm" autoComplete="off" />
            </div>
            <button className="btn bg-red text-white">Delete website</button>
          </form>
          {deleteError && <p role="alert" className="mt-2 text-sm text-red">The domain did not match, so nothing was deleted.</p>}
        </section>
      )}
    </div>
  );
}
