import clsx from "clsx";
import { Sprout } from "lucide-react";
import type { ReactNode } from "react";

export function Logo() {
  return (
    <span className="grid size-11 place-items-center rounded-full bg-green text-white" aria-hidden>
      <Sprout className="size-5" />
    </span>
  );
}

const PILL = {
  done: "border-green text-green-ink bg-white",
  waiting: "border-amber text-amber bg-amber-soft",
  failed: "border-red text-red bg-red-soft",
  later: "border-line text-muted bg-white",
  info: "border-slate/40 text-slate bg-slate-soft",
} as const;

export function StatusPill({ tone, children }: { tone: keyof typeof PILL; children: ReactNode }) {
  return (
    <span className={clsx("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", PILL[tone])}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className={clsx("grid size-10 shrink-0 place-items-center rounded-full bg-slate-soft text-sm font-semibold text-slate", className)}>
      {initials}
    </span>
  );
}

export function PageHeader({ crumb, title, actions }: { crumb: string; title: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-1 text-sm text-muted">
          <span className="text-ink">Portal</span> › {crumb}
        </p>
        <h1 className="text-3xl font-medium tracking-tight">{title}</h1>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Semi-circle gauge, after the "Track your team" card in the reference design. */
export function Gauge({ percent, label }: { percent: number; label: string }) {
  const p = Math.max(0, Math.min(100, percent));
  const r = 80;
  const len = Math.PI * r;
  return (
    <div className="relative mx-auto w-full max-w-[220px]">
      <svg viewBox="0 0 200 112" className="w-full" role="img" aria-label={`${label}: ${p}%`}>
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#dfe5e7" strokeWidth="26" />
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          stroke="var(--color-green)"
          strokeWidth="26"
          strokeDasharray={`${(p / 100) * len} ${len}`}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <div className="text-4xl font-medium tracking-tight">{p}%</div>
        <div className="text-xs text-muted">{label}</div>
      </div>
    </div>
  );
}

/** Dot column per section, after the dot-matrix chart in the reference design. */
export function DotColumns({ items }: { items: { label: string; title?: string; filled: number; total: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.total));
  return (
    <div className="grid auto-cols-fr grid-flow-col items-end gap-1 pb-1">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col items-center gap-1.5" title={`${item.title ?? item.label}: ${item.filled} of ${item.total} required fields`}>
          <div className="flex flex-col-reverse gap-1.5" style={{ height: max * 16 }}>
            {Array.from({ length: item.total }).map((_, i) => (
              <span key={i} className={clsx("size-2.5 rounded-full", i < item.filled ? "bg-slate" : "bg-slate/20")} />
            ))}
          </div>
          <span className="w-full truncate text-center text-[11px] text-muted">{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 py-14 text-center">
      <h2 className="text-xl font-medium">{title}</h2>
      <p className="max-w-md text-sm text-muted">{children}</p>
      {action}
    </div>
  );
}
