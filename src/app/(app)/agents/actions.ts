"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { currentSite } from "@/lib/sites";
import { decide, run } from "@/lib/seo/jobs";

async function selected(form: FormData) {
  const site = await currentSite();
  if (!site || site.id !== Number(form.get("site"))) redirect("/agents?notice=changed");
  return site;
}

export async function start(form: FormData) {
  await requireUser(["owner"]);
  const site = await selected(form);
  const result = await run(site, form.has("luna")).catch(() => "failed");
  revalidatePath("/agents");
  redirect("/agents?notice=" + result);
}

export async function review(form: FormData) {
  await requireUser(["owner", "reviewer"]);
  const site = await selected(form);
  const id = Number(form.get("id"));
  const idx = Number(form.get("idx"));
  const decision = String(form.get("decision"));
  if (
    Number.isInteger(id) &&
    Number.isInteger(idx) &&
    idx >= 0 &&
    ["Approved", "Needs work", "Open"].includes(decision)
  ) {
    await decide(site.id, id, idx, decision);
    revalidatePath("/agents");
  }
}
