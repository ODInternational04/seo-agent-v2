"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { summary } from "@/lib/seo/queue";
import { batch } from "./actions";
export function Controls({
  siteId,
  initial,
  owner,
}: {
  siteId: number;
  initial?: ReturnType<typeof summary>;
  owner: boolean;
}) {
  const [info, setInfo] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [limit, setLimit] = useState(1000);
  const stop = useRef(false),
    router = useRouter();
  async function start(reset: boolean) {
    if (
      reset &&
      info &&
      !window.confirm("Replace the current crawl results? Download a copy first if you need them.")
    )
      return;
    setBusy(true);
    setError("");
    stop.current = false;
    let state = reset ? undefined : info;
    try {
      do {
        const before = state;
        state = await batch(siteId, state?.id || 0, state?.revision || 0, limit);
        setInfo(state);
        if (
          state.warnings.at(-1)?.includes("requested a pause") &&
          state.warnings.length !== (before?.warnings.length || 0)
        )
          break;
        if (before && before.checked === state.checked && before.processedMaps === state.processedMaps) break;
      } while (!stop.current && state.remaining > 0);
    } catch {
      setError("Crawl interrupted. Refresh and resume the last saved batch.");
    } finally {
      setError((current) => (current.startsWith("Stopping") ? "" : current));
      setBusy(false);
      router.refresh();
    }
  }
  return (
    <div className="card space-y-4 bg-slate-soft">
      <p className="text-sm">
        Follow internal HTTPS links, sitemap indexes and robots.txt rules. Keep this tab open. Each batch is saved
        and you can resume later. Hosting usage applies.
      </p>
      {info && (
        <div aria-live="polite">
          <div className="flex flex-wrap gap-6">
            {[
              [info.checked, "URLs checked"],
              [info.remaining, "queued pages and maps"],
              [info.issues, "pages to review"],
            ].map(([n, label]) => (
              <div key={label}>
                <strong className="block text-3xl font-medium">{n}</strong>
                {label}
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm">
            {busy
              ? "Crawling…"
              : info.remaining
                ? "Paused"
                : info.warnings.length
                  ? "Finished with warnings"
                  : "Queue complete"}{" "}
            · Limit {info.limit}
          </p>
          {info.warnings.length > 0 && (
            <details className="text-sm">
              <summary>{info.warnings.length} notices</summary>
              {info.warnings.map((w, i) => (
                <p key={i} className="break-all">
                  {w}
                </p>
              ))}
            </details>
          )}
        </div>
      )}
      {owner && (
        <div className="flex flex-wrap gap-2">
          {busy ? (
            <button
              className="btn-slate"
              onClick={() => {
                stop.current = true;
                setError("Stopping after this batch.");
              }}
            >
              Pause
            </button>
          ) : (
            <>
              {!!info?.remaining && (
                <button className="btn-green" onClick={() => start(false)}>
                  Resume
                </button>
              )}
              <select
                aria-label="URL limit"
                className="rounded-full bg-white px-4"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
              >
                {[100, 1000, 5000, 20000].map((n) => (
                  <option key={n} value={n}>
                    {n} URLs
                  </option>
                ))}
              </select>
              <button className="btn-green" onClick={() => start(true)}>
                Start new crawl
              </button>
            </>
          )}
        </div>
      )}
      {error && <p role="status">{error}</p>}
    </div>
  );
}
