"use client";

import { useActionState } from "react";
import { login, setupOwner } from "@/app/actions";
import { FormMessage, SubmitButton } from "@/components/client";

export function LoginForm() {
  const [state, action] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="field" id="email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} required />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input className="field" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <FormMessage state={state} />
      <SubmitButton className="btn-green w-full" pendingText="Signing in…">Sign in</SubmitButton>
    </form>
  );
}

export function SetupForm() {
  const [state, action] = useActionState(setupOwner, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="name">Your name</label>
        <input className="field" id="name" name="name" autoComplete="name" defaultValue={state?.values?.name} required />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="field" id="email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} required />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input className="field" id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
        <p className="help">At least 10 characters.</p>
      </div>
      <FormMessage state={state} />
      <SubmitButton className="btn-green w-full" pendingText="Creating…">Create owner account</SubmitButton>
    </form>
  );
}
