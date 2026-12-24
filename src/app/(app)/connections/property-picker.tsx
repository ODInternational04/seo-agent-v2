"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { chooseProperty, fetchProperties, type FormState } from "@/app/actions";
import { FormMessage } from "@/components/client";

export function PropertyPicker({ provider, current }: { provider: string; current?: string | null }) {
  const [props, setProps] = useState<{ id: string; name: string }[] | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [selected, setSelected] = useState(current ?? "");
  const [state, setState] = useState<FormState>();
  const [pending, start] = useTransition();
  const router = useRouter();

  useEffect(() => {
    fetchProperties(provider).then((r) => {
      if (r.error) setLoadError(r.error);
      else setProps(r.properties ?? []);
    });
  }, [provider]);

  if (loadError) return <FormMessage state={{ error: loadError }} />;
  if (!props) return <p className="text-sm text-muted">Loading properties from Google…</p>;
  if (!props.length)
    return (
      <FormMessage
        state={{
          error:
            provider === "gsc"
              ? "This Google account has no verified Search Console properties. Connect with the account that owns the site in Search Console."
              : "No accessible properties, locations or merchant accounts. Check account permissions.",
        }}
      />
    );

  return (
    <div className="space-y-3">
      <label className="label" htmlFor={`prop-${provider}`}>
        {provider === "gsc"
          ? "Search Console property for this site"
          : "Property, location or merchant account for this site"}
      </label>
      <div className="flex flex-wrap gap-2">
        <select
          id={`prop-${provider}`}
          className="field max-w-md"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          <option value="">Choose…</option>
          {props.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn-green"
          disabled={!selected || pending}
          onClick={() =>
            start(async () => {
              const res = await chooseProperty(
                provider,
                selected,
                props.find((p) => p.id === selected)?.name ?? selected,
              );
              setState(res);
              router.refresh();
            })
          }
        >
          {pending ? "Checking…" : "Use this property"}
        </button>
      </div>
      <FormMessage state={state} />
    </div>
  );
}
