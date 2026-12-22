"use client";

import { useActionState, useRef, useEffect } from "react";
import { addTeamMember } from "@/app/actions";
import { FormMessage, SubmitButton } from "@/components/client";

export function TeamForm() {
  const [state, action] = useActionState(addTeamMember, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="grid gap-3 md:grid-cols-2">
      <div>
        <label className="label" htmlFor="t-name">Name</label>
        <input className="field" id="t-name" name="name" defaultValue={state?.values?.name} required />
      </div>
      <div>
        <label className="label" htmlFor="t-email">Email</label>
        <input className="field" id="t-email" name="email" type="email" defaultValue={state?.values?.email} required />
      </div>
      <div>
        <label className="label" htmlFor="t-role">Role</label>
        <select className="field" id="t-role" name="role" defaultValue={state?.values?.role ?? "reviewer"}>
          <option value="reviewer">Content reviewer: edits Site Profile, reviews content</option>
          <option value="tech">Tech team: sees tech tickets and approved handoffs</option>
          <option value="owner">Owner: full access</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="t-password">Temporary password</label>
        <input className="field" id="t-password" name="password" type="text" minLength={10} autoComplete="off" required />
        <p className="help">At least 10 characters. Share it with them directly.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 md:col-span-2">
        <SubmitButton pendingText="Adding…">Add person</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
