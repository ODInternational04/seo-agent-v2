"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFormStatus } from "react-dom";
import clsx from "clsx";
import { ChevronDown, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { switchSite, type FormState } from "@/app/actions";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/profile", label: "Site Profile" },
  { href: "/connections", label: "Connections" },
  { href: "/inbox", label: "Suggestions", soon: true },
  { href: "/content", label: "Content review", soon: true },
  { href: "/tickets", label: "Tech tickets", soon: true },
  { href: "/settings", label: "Settings" },
];

export function MainNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-2">
      {NAV.map((item) => {
        const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
        if (item.soon) {
          return (
            <span key={item.href} title="Arrives in a later phase" className="cursor-default rounded-full border border-line px-4 py-2 text-sm text-muted/70">
              {item.label}
            </span>
          );
        }
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "rounded-full px-4 py-2 text-sm transition",
              active ? "bg-green font-medium text-ink" : "border border-line bg-white text-ink hover:bg-surface",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SiteSwitcher({ sites, currentId, canAdd }: { sites: { id: number; name: string; domain: string }[]; currentId?: number; canAdd: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <form action={switchSite} className="relative">
        <label htmlFor="site-switcher" className="sr-only">
          Website
        </label>
        <select
          id="site-switcher"
          name="siteId"
          defaultValue={currentId}
          key={currentId}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          className="appearance-none rounded-full border border-line bg-white py-2 pl-4 pr-10 text-sm font-medium"
        >
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.domain}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      </form>
      {canAdd && (
        <Link href="/sites/new" className="grid size-10 place-items-center rounded-full border border-line bg-white hover:bg-surface" title="Add website">
          <Plus className="size-4" />
          <span className="sr-only">Add website</span>
        </Link>
      )}
    </div>
  );
}

export function SubmitButton({ children, className = "btn-green", pendingText = "Saving…" }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={clsx("rounded-2xl px-4 py-2 text-sm", state.error ? "bg-red-soft text-red" : "bg-green-soft text-green-ink")}>
      {state.error ?? state.ok}
    </p>
  );
}
