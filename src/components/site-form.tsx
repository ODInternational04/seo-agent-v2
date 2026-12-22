"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions";
import { FormMessage, SubmitButton } from "./client";

const TYPES = [
  { id: "local", label: "Local", hint: "Physical location(s) or service area. Turns on the Local SEO agent and GBP checks." },
  { id: "ecommerce", label: "E-commerce", hint: "Sells products online. Adds product, category and Merchant Center checks." },
  { id: "international", label: "International", hint: "Several countries or languages. Adds hreflang checks." },
  { id: "publisher", label: "Publisher / blog", hint: "Content is the product. Adds News and Discover checks." },
  { id: "programmatic", label: "Programmatic pages", hint: "Many template pages (locations, listings). Adds template quality checks." },
];

export function SiteForm({
  action,
  initial,
  submitLabel,
  disabled,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  initial?: { name: string; domain: string; siteTypes: string[] };
  submitLabel: string;
  disabled?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [types, setTypes] = useState<string[]>(initial?.siteTypes ?? []);
  const hybrid = types.includes("local") && types.includes("ecommerce");

  return (
    <form action={formAction} className="space-y-5">
      <fieldset disabled={disabled} className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">Site name</label>
            <input className="field" id="name" name="name" defaultValue={state?.values?.name ?? initial?.name} placeholder="Acme Plumbing" required />
          </div>
          <div>
            <label className="label" htmlFor="domain">Domain</label>
            <input className="field" id="domain" name="domain" defaultValue={state?.values?.domain ?? initial?.domain} placeholder="acmeplumbing.com" required />
          </div>
        </div>

        <div>
          <span className="label">Site type</span>
          <p className="help mb-3 !mt-0">Pick every type that applies. A shop with physical stores is both Local and E-commerce.</p>
          <div className="grid gap-2 md:grid-cols-2">
            {TYPES.map((t) => (
              <label key={t.id} className="flex cursor-pointer gap-3 rounded-3xl border border-line bg-white p-4 has-[:checked]:border-green has-[:checked]:bg-green-soft">
                <input
                  type="checkbox"
                  name="siteTypes"
                  value={t.id}
                  checked={types.includes(t.id)}
                  onChange={(e) => setTypes((prev) => (e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)))}
                  className="mt-1 accent-[var(--color-green-ink)]"
                />
                <span>
                  <span className="block text-sm font-medium">{t.label}</span>
                  <span className="block text-xs text-muted">{t.hint}</span>
                </span>
              </label>
            ))}
          </div>
          {hybrid && (
            <p className="mt-3 rounded-2xl bg-slate-soft px-4 py-3 text-sm text-slate">
              Local + E-commerce: the Site Profile adds a section on store pickup and stock per store, and agents keep “buy online” keywords on category pages and “near me / in [city]” keywords on store pages so the two don&apos;t compete.
            </p>
          )}
        </div>
      </fieldset>
      <FormMessage state={state} />
      {!disabled && <SubmitButton>{submitLabel}</SubmitButton>}
    </form>
  );
}
