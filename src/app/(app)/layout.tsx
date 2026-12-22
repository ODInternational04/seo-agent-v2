import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireUser, can } from "@/lib/auth";
import { currentSite, listSites } from "@/lib/sites";
import { logout } from "@/app/actions";
import { MainNav, SiteSwitcher } from "@/components/client";
import { Avatar, Logo } from "@/components/ui";

const ROLE_LABEL = { owner: "Owner", reviewer: "Content reviewer", tech: "Tech team" } as const;

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const sites = (await listSites());
  const site = await currentSite();

  return (
    <div className="mx-auto max-w-[1440px] p-3 sm:p-6">
      <div className="overflow-hidden rounded-[32px] bg-white shadow-sm">
        <header className="flex flex-wrap items-center gap-4 border-b border-line px-6 py-5">
          <Link href="/" aria-label="Dashboard">
            <Logo />
          </Link>
          <MainNav />
          <div className="ml-auto flex items-center gap-3">
            {sites.length > 0 && (
              <SiteSwitcher sites={sites.map(({ id, name, domain }) => ({ id, name, domain }))} currentId={site?.id} canAdd={can.manageSites(user)} />
            )}
            <div className="flex items-center gap-2 border-l border-line pl-3">
              <Avatar name={user.name} />
              <div className="hidden text-xs leading-tight lg:block">
                <div className="font-medium text-ink">{user.name}</div>
                <div className="text-muted">{ROLE_LABEL[user.role]}</div>
              </div>
              <form action={logout}>
                <button className="grid size-10 place-items-center rounded-full hover:bg-surface" title="Sign out">
                  <LogOut className="size-4" />
                  <span className="sr-only">Sign out</span>
                </button>
              </form>
            </div>
          </div>
        </header>
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
