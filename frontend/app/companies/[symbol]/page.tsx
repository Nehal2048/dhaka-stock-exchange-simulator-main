// Feature 5: Individual Company Details and Stock Analysis
// Owner: Jubair · Sprint 1 · Page for one company, e.g. /companies/GP
import { Suspense } from "react";
import { SiteHeader } from "../../components/site-header";
import { CompanyDetails } from "./company-details";

export default function CompanyPage({
  params,
}: PageProps<"/companies/[symbol]">) {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 dark:bg-zinc-950">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {/* The symbol is only known when the page is requested, so it loads inside Suspense. */}
        <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
          {params.then(({ symbol }) => (
            <CompanyDetails symbol={decodeURIComponent(symbol).toUpperCase()} />
          ))}
        </Suspense>
      </main>
    </div>
  );
}
