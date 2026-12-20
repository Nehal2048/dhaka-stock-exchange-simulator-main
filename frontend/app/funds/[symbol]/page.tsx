import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "../../components/site-header";
import { FundDetailsView } from "./fund-details";

async function FundDetailsLoader({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const { symbol } = await params;
  return <FundDetailsView symbol={decodeURIComponent(symbol).toUpperCase()} />;
}

export default function FundPage({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-8 sm:px-6">
        <Link
          href="/funds"
          className="inline-block text-sm text-link hover:underline"
        >
          &larr; Back to funds
        </Link>
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
          <FundDetailsLoader params={params} />
        </Suspense>
      </main>
    </div>
  );
}