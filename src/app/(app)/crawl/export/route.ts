import { requireUser } from "@/lib/auth";
import { currentSite } from "@/lib/sites";
import { readPart } from "@/lib/seo/storage";
export async function GET(request: Request) {
  await requireUser();
  const site = await currentSite();
  if (!site || Number(new URL(request.url).searchParams.get("site")) !== site.id)
    return new Response(null, { status: 404 });
  const scan = await readPart(site.id, "crawl");
  if (!scan || scan.domain !== site.domain) return new Response(null, { status: 404 });
  const rows = [
    ["URL", "HTTP", "Title", "Findings"],
    ...scan.rows.map((r) => [r.url, String(r.status), r.title, r.issues.join(" | ")]),
  ];
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const row of rows)
          controller.enqueue(
            new TextEncoder().encode(
              row.map((v) => '"' + (/^\s*[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"').join(",") +
                "\r\n",
            ),
          );
        controller.close();
      },
    }),
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=crawl.csv",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
