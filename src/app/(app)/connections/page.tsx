import { eq } from "drizzle-orm";
import { requireUser, can } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { currentSite } from "@/lib/sites";
import { GOOGLE_PROVIDERS, googleConfigured, redirectUri, type GoogleProvider } from "@/lib/google";
import { disconnect, testConnection } from "@/app/actions";
import { EmptyState, PageHeader, StatusPill } from "@/components/ui";
import { PropertyPicker } from "./property-picker";

import { Manual } from "./providers";
export const maxDuration = 120;

export default async function ConnectionsPage(props: PageProps<"/connections">) {
  const user = await requireUser();
  const site = await currentSite();
  if (!site) return <EmptyState title="No website yet">Add a website first, then connect its data.</EmptyState>;

  const sp = await props.searchParams;
  const error = typeof sp.error === "string" ? sp.error : undefined;
  const owner = can.manageConnections(user);
  const conns = await db.select().from(schema.connections).where(eq(schema.connections.siteId, site.id));
  const configured = googleConfigured();

  return (
    <>
      <PageHeader crumb="Connections" title={`Data for ${site.name}`} />
      <p className="-mt-3 mb-6 max-w-3xl text-sm text-muted">
        Each website has its own connections. Runs are manual. IndexNow submissions and paid operations require
        separate confirmation.
      </p>

      <div className="card mb-4 text-sm">
        <h2 className="font-medium">GPT-6 Luna · OpenAI API</h2>
        <p>
          Owners can request a content draft and an AI visibility sample in Agents. Only manual runs are enabled.
        </p>
        <p className="mt-2">
          PageSpeed Insights checks mobile performance on each run. Reports show quota or availability issues.
        </p>
      </div>
      {error && (
        <p role="alert" className="mb-4 rounded-2xl bg-red-soft px-4 py-3 text-sm text-red">
          {error}
        </p>
      )}
      {!configured && (
        <div className="mb-6 rounded-[28px] bg-amber-soft p-5 text-sm text-ink">
          <p className="font-medium">Google sign-in is not set up yet</p>
          <p className="mt-1 text-muted">
            Create an OAuth client in Google Cloud (type “Web application”), enable the Search Console API, Google
            Analytics Admin API, Google Analytics Data API, Business Profile APIs and Merchant API, and add this
            redirect URI:
          </p>
          <code className="mt-2 block rounded-xl bg-white px-3 py-2 text-xs">{redirectUri()}</code>
          <p className="mt-2 text-muted">Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel and redeploy.</p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {(Object.keys(GOOGLE_PROVIDERS) as GoogleProvider[]).map((p) => {
          const info = GOOGLE_PROVIDERS[p];
          const c = conns.find((x) => x.provider === p);
          const choosing = c && (c.status === "needs_property" || sp.choose === p || sp.change === p);
          return (
            <div key={p} className="card">
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-medium">{info.name}</h2>
                  <p className="text-sm text-muted">{info.what}</p>
                </div>
                {!c ? (
                  <StatusPill tone="waiting">Not connected</StatusPill>
                ) : c.status === "connected" ? (
                  <StatusPill tone="done">Connected</StatusPill>
                ) : c.status === "error" ? (
                  <StatusPill tone="failed">Failed</StatusPill>
                ) : (
                  <StatusPill tone="waiting">Choose property</StatusPill>
                )}
              </div>

              {c && (
                <dl className="my-4 grid grid-cols-[110px_1fr] gap-y-1 text-sm">
                  <dt className="text-muted">Google account</dt>
                  <dd className="truncate">{c.accountEmail ?? "Unknown"}</dd>
                  {c.propertyName && (
                    <>
                      <dt className="text-muted">Property</dt>
                      <dd className="truncate">{c.propertyName}</dd>
                    </>
                  )}
                  {c.lastCheckedAt && (
                    <>
                      <dt className="text-muted">Last check</dt>
                      <dd className={"whitespace-pre-line break-words " + (c.status === "error" ? "text-red" : "")}>
                        {c.status === "error" ? c.lastError : c.lastCheckSummary}
                      </dd>
                    </>
                  )}
                </dl>
              )}

              {owner && choosing && <PropertyPicker provider={p} current={c?.propertyId} />}

              {owner ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {!c ? (
                    <a
                      href={`/api/connections/google/start?provider=${p}`}
                      className={configured ? "btn-green" : "btn-green pointer-events-none opacity-50"}
                      aria-disabled={!configured}
                    >
                      Connect with Google
                    </a>
                  ) : (
                    <>
                      {c.propertyId && (
                        <form action={testConnection}>
                          <input type="hidden" name="provider" value={p} />
                          <button className="btn-slate">Check again</button>
                        </form>
                      )}
                      {c.propertyId && !choosing && (
                        <a href={`/connections?change=${p}`} className="btn-ghost">
                          Change property
                        </a>
                      )}
                      <a href={`/api/connections/google/start?provider=${p}`} className="btn-ghost">
                        Reconnect
                      </a>
                      <form action={disconnect}>
                        <input type="hidden" name="provider" value={p} />
                        <button className="btn-ghost text-red">Disconnect</button>
                      </form>
                    </>
                  )}
                </div>
              ) : (
                <p className="mt-4 text-xs text-muted">Only the owner can change connections.</p>
              )}
            </div>
          );
        })}
      </div>

      <Manual
        site={site.id}
        role={user.role}
        connections={conns}
        open={String(sp.open || "")}
        notice={typeof sp.notice === "string" ? sp.notice : ""}
      />
    </>
  );
}
