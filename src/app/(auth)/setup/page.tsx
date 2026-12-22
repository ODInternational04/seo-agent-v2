export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { hasAnyUser } from "@/lib/auth";
import { SetupForm } from "../auth-forms";

export default async function SetupPage() {
  // Only available until the first account exists.
  if ((await hasAnyUser())) redirect("/login");
  return (
    <>
      <h1 className="mb-1 text-2xl font-medium">Set up your workspace</h1>
      <p className="mb-6 text-sm text-muted">Create the owner account. You can add your content reviewers and tech team afterwards.</p>
      <SetupForm />
    </>
  );
}
