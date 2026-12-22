import { Logo } from "@/components/ui";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-md rounded-[32px] bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <Logo />
          <span className="text-lg font-medium">SEO Agents</span>
        </div>
        {children}
      </div>
    </main>
  );
}
