"use client";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto max-w-lg p-8">
      <h1 className="mb-3 text-2xl font-medium">We couldn&apos;t load the workspace</h1>
      <p className="mb-6 text-muted">The server couldn&apos;t complete your request. Please try again in a moment.</p>
      <button className="btn-green" onClick={() => retry()}>Try again</button>
    </main>
  );
}
