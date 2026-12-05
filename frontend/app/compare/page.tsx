// Feature 13: Stock Comparison Page · Owner: Jubair
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteHeader } from '../components/site-header';
import { CompareView } from './compare-view';

export const metadata: Metadata = { title: 'Compare · DSE Simulator' };

// Same layout as every other page: the site header stays on top, with the
// comparison below it.
export default function ComparePage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <Suspense
        fallback={
          <main className="mx-auto max-w-6xl p-4 text-sm text-muted">
            Loading comparison…
          </main>
        }
      >
        <CompareView />
      </Suspense>
    </div>
  );
}
