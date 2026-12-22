"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import type { Field, Section } from "@/lib/profile-schema";
import { saveProfileSection, type FormState } from "@/app/actions";
import { FormMessage } from "@/components/client";

type Row = Record<string, string>;
type Values = Record<string, string | Row[]>;

function initialValues(section: Section, data: Record<string, unknown>): Values {
  const v: Values = {};
  for (const f of section.fields) {
    const raw = data[f.key];
    if (f.type === "group") v[f.key] = Array.isArray(raw) && raw.length ? (raw as Row[]) : [{}];
    else if (f.type === "list") v[f.key] = Array.isArray(raw) ? (raw as string[]).join("\n") : "";
    else v[f.key] = String(raw ?? "");
  }
  return v;
}

export function SectionEditor({ section, data, readOnly }: { section: Section; data: Record<string, unknown>; readOnly: boolean }) {
  const [values, setValues] = useState<Values>(() => initialValues(section, data));
  const [state, setState] = useState<FormState>();
  const [pending, start] = useTransition();
  const router = useRouter();

  const set = (key: string, value: string | Row[]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setState(undefined);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveProfileSection(section.id, values);
      setState(res);
      if (res?.ok) router.refresh();
    });
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <fieldset disabled={readOnly || pending} className="space-y-5">
        {section.fields.map((f) => (
          <FieldInput key={f.key} field={f} value={values[f.key]} onChange={(v) => set(f.key, v)} />
        ))}
      </fieldset>
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 bg-surface pt-3">
        {!readOnly && (
          <button className="btn-green" disabled={pending}>
            {pending ? "Saving…" : `Save ${section.title}`}
          </button>
        )}
        {readOnly && <p className="text-sm text-muted">Your role can view the profile but not edit it.</p>}
        <FormMessage state={state} />
      </div>
    </form>
  );
}

function FieldInput({ field, value, onChange }: { field: Field; value: string | Row[]; onChange: (v: string | Row[]) => void }) {
  const id = `f-${field.key}`;
  const label = (
    <label className="label" htmlFor={field.type === "group" ? undefined : id}>
      {field.label}
      {field.required && <span className="ml-1 text-xs font-normal text-amber">required</span>}
    </label>
  );
  const help = field.help && <p className="help">{field.help}</p>;

  if (field.type === "group") {
    const rows = value as Row[];
    return (
      <div>
        {label}
        {help}
        <div className="mt-2 space-y-3">
          {rows.map((row, i) => (
            <div key={i} className="rounded-3xl border border-line bg-white p-4">
              <div className="grid gap-3 md:grid-cols-2">
                {field.fields.map((sf) => {
                  const sid = `${id}-${i}-${sf.key}`;
                  const common = {
                    id: sid,
                    className: "field",
                    placeholder: sf.placeholder,
                    value: row[sf.key] ?? "",
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                      onChange(rows.map((r, j) => (j === i ? { ...r, [sf.key]: e.target.value } : r))),
                  };
                  return (
                    <div key={sf.key} className={sf.multiline ? "md:col-span-2" : undefined}>
                      <label className="mb-1 block text-xs text-muted" htmlFor={sid}>
                        {sf.label}
                      </label>
                      {sf.multiline ? <textarea rows={2} {...common} /> : <input {...common} />}
                    </div>
                  );
                })}
              </div>
              {rows.length > 1 && (
                <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="mt-3 inline-flex items-center gap-1 text-xs text-red">
                  <Trash2 className="size-3.5" /> Remove
                </button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => onChange([...rows, {}])} className="btn-ghost">
            <Plus className="size-4" /> {field.addLabel}
          </button>
        </div>
      </div>
    );
  }

  const text = value as string;
  return (
    <div>
      {label}
      {field.type === "select" ? (
        <select id={id} className="field" value={text} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {field.options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : field.type === "textarea" || field.type === "list" ? (
        <textarea id={id} className="field" rows={field.type === "list" ? 4 : 3} placeholder={field.placeholder} value={text} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} type={field.type === "url" ? "url" : "text"} className="field" placeholder={field.placeholder} value={text} onChange={(e) => onChange(e.target.value)} />
      )}
      {help}
    </div>
  );
}
