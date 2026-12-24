import { catalogue, paid, needsInput, type Platform } from "@/lib/integrations/catalog";
import { readPart } from "@/lib/seo/storage";
import type { Connection, Role } from "@/lib/db/schema";
import { SubmitButton } from "@/components/client";
import { providerAction, backlinks, plan } from "./manual";

export async function Manual({
  site,
  role,
  connections,
  open,
  notice,
}: {
  site: number;
  role: Role;
  connections: Connection[];
  open: string;
  notice: string;
}) {
  const owner = role === "owner";
  const hidden = <input name="site" type="hidden" value={site} />;
  const links = (await readPart(site, "links")) || [],
    drafts = (await readPart(site, "drafts")) || [];
  const message = (id: string) =>
    open === id && notice ? (
      <p role="status" className="rounded-2xl bg-white p-3 text-sm">
        {notice}
      </p>
    ) : null;
  return (
    <>
      <div className="mt-10 mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-medium">Manual integrations</h2>
        <div className="flex gap-2">
          <a href="#backlinks" className="btn-ghost">
            Backlinks · {links.length}
          </a>
          <a href="#planner" className="btn-ghost">
            Social drafts · {drafts.length}
          </a>
        </div>
      </div>
      <p className="mb-5 text-sm text-muted">
        Settings are encrypted per website. Only owners can run requests. Results replace the previous check. Paid
        providers bill directly.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {(Object.keys(catalogue) as Platform[]).map((p) => {
          const spec = catalogue[p],
            c = connections.find((x) => x.provider === p),
            saved = !!c?.encryptedTokens || !spec.fields.length;
          const base = (
            <>
              {hidden}
              <input type="hidden" name="provider" value={p} />
            </>
          );
          return (
            <details key={p} id={p} open={open === p} className="card scroll-mt-6 min-w-0">
              <summary className="cursor-pointer">
                <span className="font-medium">{spec.name}</span>
                <span className="float-right rounded-full bg-white px-3 py-1 text-xs">
                  {c?.status === "connected"
                    ? "Last run successful"
                    : c?.status === "error"
                      ? "Check failed"
                      : !spec.fields.length
                        ? "Public API"
                        : saved
                          ? "Saved · untested"
                          : "Setup needed"}
                </span>
              </summary>
              <div className="mt-4 space-y-4 text-sm">
                <p>{spec.description}</p>
                {message(p)}
                {owner && spec.fields.length > 0 && (
                  <details open={!saved}>
                    <summary className="cursor-pointer font-medium">
                      {saved ? "Replace credentials" : "Configure"}
                    </summary>
                    <form className="mt-3 grid gap-3" action={providerAction}>
                      {base}
                      <input type="hidden" name="action" value="save" />
                      {spec.fields.map((label, i) => (
                        <label key={label}>
                          {label}
                          <input
                            type={i === 0 ? "password" : "text"}
                            name={"field" + i}
                            className="field mt-1"
                            autoComplete="off"
                            required
                            maxLength={8000}
                          />
                        </label>
                      ))}
                      <SubmitButton className="btn-slate">Save settings</SubmitButton>
                    </form>
                  </details>
                )}
                {owner &&
                  saved &&
                  Object.entries(spec.actions).map(([id, label]) => (
                    <form key={id} className="space-y-2 border-t border-line pt-3" action={providerAction}>
                      {base}
                      <input type="hidden" name="action" value={id} />
                      {needsInput(id) && (
                        <label className="block">
                          {
                            (
                              {
                                submit: "Changed URLs",
                                answer: "Question",
                                status: "Task ID",
                                create: "Image brief",
                                ranks: "Competitor domain",
                                grid: "Keyword | latitude | longitude",
                                volume: "Keyword",
                                read: "Tool name | JSON arguments",
                              } as Record<string, string>
                            )[id]
                          }
                          <textarea
                            name="input"
                            className="field mt-1"
                            required
                            rows={id === "submit" ? 4 : 2}
                            maxLength={12000}
                          />
                        </label>
                      )}
                      {(paid(p, id) || id === "submit") && (
                        <label className="flex items-center gap-2">
                          <input type="checkbox" required name="confirm" />
                          {id === "submit"
                            ? "Send these URLs to IndexNow"
                            : "Allow this paid request" + (id === "grid" ? " (nine tasks)" : "")}
                        </label>
                      )}
                      <SubmitButton pendingText="Request in progress…">{label}</SubmitButton>
                    </form>
                  ))}
                {c?.lastError && <p className="text-red">{c.lastError}</p>}
                {c?.lastCheckSummary && owner && (
                  <div className="rounded-2xl bg-white p-4">
                    <p className="mb-2 text-xs text-muted">
                      Last successful response · {c.lastCheckedAt?.toISOString().slice(0, 16).replace("T", " ")} UTC
                    </p>
                    <div className="max-h-80 overflow-auto whitespace-pre-wrap break-all">{c.lastCheckSummary}</div>
                  </div>
                )}
                {owner && c && spec.fields.length > 0 && (
                  <form action={providerAction}>
                    {base}
                    <input type="hidden" name="action" value="remove" />
                    <button className="text-red">Remove settings</button>
                  </form>
                )}
              </div>
            </details>
          );
        })}
      </div>
      <section id="backlinks" className="card mt-6 scroll-mt-6 space-y-4">
        <h2 className="text-xl font-medium">Backlink discovery</h2>
        <p className="text-sm">
          Use Bing or DataForSEO above, import external HTTPS pages, or find referrers in the last 90 days of GA4
          data. Referrals can come from redirects or apps. Verify them against the page HTML. Up to 500 candidates
          per site.
        </p>
        {message("backlinks")}
        {owner && (
          <>
            <form action={backlinks} className="space-y-2">
              {hidden}
              <input type="hidden" name="action" value="add" />
              <textarea
                className="field"
                name="urls"
                aria-label="Referring URLs"
                placeholder="One external URL per line, up to 100"
                required
                maxLength={100000}
              />
              <SubmitButton className="btn-ghost">Import URLs</SubmitButton>
            </form>
            <div className="flex flex-wrap gap-2">
              {[
                ["ga4", "Discover from GA4"],
                ["verify", "Verify next 8 pages"],
              ].map(([a, label]) => (
                <form action={backlinks} key={a}>
                  {hidden}
                  <input name="action" type="hidden" value={a} />
                  <SubmitButton pendingText="Checking…">{label}</SubmitButton>
                </form>
              ))}
            </div>
          </>
        )}
        <p className="text-sm font-medium">
          {links.filter((x) => x.result?.startsWith("Verified")).length} verified ·{" "}
          {links.filter((x) => !x.checked).length} unchecked · {links.length} total
        </p>
        <ul className="max-h-96 divide-y divide-line overflow-auto">
          {links.map((x) => (
            <li key={x.url} className="flex justify-between gap-4 py-3 text-sm">
              <div className="break-all">
                {x.url}
                <p className="text-muted">
                  {x.source} · {x.result || "Unchecked"}{" "}
                  {x.checked && new Date(x.checked).toISOString().slice(0, 10)}
                </p>
              </div>
              {owner && (
                <form action={backlinks}>
                  {hidden}
                  <input name="url" type="hidden" value={x.url} />
                  <button name="action" value="delete">
                    Remove
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section id="planner" className="card mt-6 scroll-mt-6 space-y-4">
        <h2 className="text-xl font-medium">Social draft planner</h2>
        <p className="text-sm">
          Choose a target date for review. Drafts stay here until your team publishes them manually.
        </p>
        {message("planner")}
        {role !== "tech" && drafts.length < 100 && (
          <form action={plan} className="grid gap-3 md:grid-cols-2">
            {hidden}
            <label>
              Channel
              <select name="channel" className="field">
                {["SocialPilot", "Facebook", "Instagram", "LinkedIn"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Target date
              <input type="date" className="field" name="date" required />
            </label>
            <textarea
              name="body"
              aria-label="Draft post"
              className="field md:col-span-2"
              rows={3}
              placeholder="Write or paste a draft from Agents"
              required
              maxLength={3000}
            />
            <SubmitButton>Save draft</SubmitButton>
          </form>
        )}
        {drafts.map((d) => (
          <div className="rounded-2xl bg-white p-4" key={d.id}>
            <strong>
              {d.date} · {d.channel}
            </strong>
            <p className="whitespace-pre-wrap break-words text-sm">{d.text}</p>
            {role !== "tech" && (
              <form action={plan}>
                {hidden}
                <button className="text-xs text-red" name="id" value={d.id}>
                  Remove draft
                </button>
              </form>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
