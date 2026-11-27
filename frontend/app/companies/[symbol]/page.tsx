import { Suspense } from 'react';
import Link from 'next/link';
import { SiteHeader } from '../../components/site-header';
import CompanyDetails from './company-details';

// In Next.js 16 `params` is a Promise, and the symbol is only known per request,
// so it is read inside <Suspense>. The data itself is loaded in the browser
// (company-details.tsx), because the API needs the login token stored there.
export default function CompanyPage({ params }: PageProps<'/companies/[symbol]'>) {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="container mx-auto p-4 space-y-4">
        <Link href="/companies" className="text-link hover:underline mb-4 inline-block">
          &larr; Back to companies
        </Link>
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          {params.then(({ symbol }) => (
            <CompanyDetails symbol={decodeURIComponent(symbol).toUpperCase()} />
          ))}
        </Suspense>
      </main>
    </div>
  );
}
