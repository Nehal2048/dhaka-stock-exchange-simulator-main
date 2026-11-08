// lib/company-details-api.ts

export interface CompanyFinancials {
  symbol: string;
  name: string;
  sector: string;
  ltp: number;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  peRatio: number;
  eps: number;
  marketCap: string;
}

export interface PriceHistory {
  date: string;
  price: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export async function getCompanyDetails(symbol: string): Promise<CompanyFinancials> {
  const res = await fetch(`${API_BASE}/companies/${symbol}`, {
    cache: 'no-store', // Always fetch fresh market data
  });
  
  if (!res.ok) {
    throw new Error(`Failed to fetch details for ${symbol}`);
  }
  
  const data = await res.json();
  // Depending on how your backend nests the response, adjust this:
  return data.details || data; 
}

export async function getCompanyHistory(symbol: string, days: number = 30): Promise<PriceHistory[]> {
  const res = await fetch(`${API_BASE}/companies/${symbol}/history?days=${days}`, {
    cache: 'no-store',
  });
  
  if (!res.ok) {
    throw new Error(`Failed to fetch history for ${symbol}`);
  }
  
  return res.json();
}