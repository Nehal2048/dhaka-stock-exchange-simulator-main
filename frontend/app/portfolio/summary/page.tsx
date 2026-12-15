// Feature 11: Account Summary Page · Owner: Jubair
import { Suspense } from 'react';
import { SummaryView } from './summary-view';

export default function AccountSummaryPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-5xl p-4 text-sm text-muted">
          Loading account summary…
        </main>
      }
    >
      <SummaryView />
    </Suspense>
  );
}