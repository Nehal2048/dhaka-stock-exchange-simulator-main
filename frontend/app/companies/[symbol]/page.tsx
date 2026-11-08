import { getCompanyDetails, getCompanyHistory } from '@/lib/company-details-api';
import CompanyDetails from './company-details';
import { notFound } from 'next/navigation';
import Link from 'next/link';

export default async function CompanyPage({ params }: { params: { symbol: string } }) {
  try {
    const symbol = params.symbol.toUpperCase();
    
    // Fetch both details and default 30-day history in parallel
    const [details, initialHistory] = await Promise.all([
      getCompanyDetails(symbol),
      getCompanyHistory(symbol, 30)
    ]);

    return (
      <main className="container mx-auto p-4 space-y-4">
        <Link href="/" className="text-link hover:underline mb-4 inline-block">
          &larr; Back to Market Directory
        </Link>
        <CompanyDetails 
          symbol={symbol} 
          details={details} 
          initialHistory={initialHistory} 
        />
      </main>
    );
  } catch (error) {
    notFound();
  }
}