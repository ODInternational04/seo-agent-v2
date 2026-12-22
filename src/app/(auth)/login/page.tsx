export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { currentUser, hasAnyUser } from "@/lib/auth";
import { LoginForm } from "../auth-forms";

export default async function LoginPage() {
  if (!(await hasAnyUser())) redirect("/setup");
  if (await currentUser()) redirect("/");
  return (
    <>
      <h1 className="mb-1 text-2xl font-medium">Welcome back</h1>
      <p className="mb-6 text-sm text-muted">Sign in to see this week&apos;s SEO work.</p>
      <LoginForm />
    </>
  );
}
