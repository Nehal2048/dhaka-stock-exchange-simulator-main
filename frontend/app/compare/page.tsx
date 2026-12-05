// Feature 13: Stock Comparison Page · Owner: Jubair
import { Suspense } from 'react';
import { CompareView } from './compare-view';

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-6xl p-4 text-sm text-muted">
          Loading comparison…
        </main>
      }
    >
      <CompareView />
    </Suspense>
  );
}