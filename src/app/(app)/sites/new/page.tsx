import { requireUser } from "@/lib/auth";
import { createSite } from "@/app/actions";
import { SiteForm } from "@/components/site-form";
import { PageHeader } from "@/components/ui";

export default async function NewSitePage() {
  await requireUser(["owner"]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader crumb="Add website" title="Add a website" />
      <div className="card">
        <SiteForm action={createSite} submitLabel="Add website and open its profile" />
      </div>
    </div>
  );
}
