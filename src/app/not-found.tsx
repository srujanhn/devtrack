import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-muted">It may have been deleted, or you may not have access to it.</p>
        <Link href="/dashboard" className="mt-6 inline-block font-medium text-accent underline underline-offset-4">
          Go to your dashboard
        </Link>
      </div>
    </main>
  );
}
