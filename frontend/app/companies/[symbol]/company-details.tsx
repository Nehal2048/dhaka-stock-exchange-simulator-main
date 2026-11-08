'use client';

import React, { useState } from 'react';
import { CompanyFinancials, PriceHistory, getCompanyHistory } from '@/lib/company-details-api';

export default function CompanyDetails({
  symbol,
  details,
  initialHistory,
}: {
  symbol: string;
  details: CompanyFinancials;
  initialHistory: PriceHistory[];
}) {
  const [history, setHistory] = useState<PriceHistory[]>(initialHistory);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(false);

  const formatCurrency = (val: number) => `৳${val.toFixed(2)}`;
  
  const change = details.ltp - details.close;
  const changePct = (change / details.close) * 100;
  const isPositive = change >= 0;
  const colorClass = isPositive ? 'text-success' : 'text-danger';

  const handleTimeframeChange = async (newDays: number) => {
    setDays(newDays);
    setLoading(true);
    try {
      const newHistory = await getCompanyHistory(symbol, newDays);
      setHistory(newHistory);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Card */}
      <div className="bg-surface border border-border p-6 rounded-lg shadow-sm">
        <h1 className="text-3xl font-bold text-foreground">
          {details.name || details.symbol} ({details.symbol})
        </h1>
        <p className="text-muted mb-4">{details.sector}</p>
        <div className="flex items-baseline space-x-4">
          <span className="text-4xl font-bold text-foreground">
            {formatCurrency(details.ltp)}
          </span>
          <span className={`text-xl font-bold ${colorClass}`}>
            {isPositive ? '+' : ''}{change.toFixed(2)} ({changePct.toFixed(2)}%)
          </span>
        </div>
      </div>

      {/* Financial Data Grid */}
      <div className="bg-surface border border-border p-6 rounded-lg shadow-sm">
        <h2 className="text-xl font-bold text-foreground mb-4 border-b border-border pb-2">
          Market Data & Financials
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <StatBox label="Open / Close" value={`${formatCurrency(details.open)} / ${formatCurrency(details.close)}`} />
          <StatBox label="Day's High / Low" value={`${formatCurrency(details.high)} / ${formatCurrency(details.low)}`} />
          <StatBox label="Trading Volume" value={details.volume.toLocaleString()} />
          <StatBox label="P/E Ratio" value={details.peRatio?.toString() || 'N/A'} />
          <StatBox label="EPS" value={details.eps ? `৳${details.eps}` : 'N/A'} />
          <StatBox label="Market Cap" value={details.marketCap || 'N/A'} />
        </div>
      </div>

      {/* Chart Card */}
      <div className="bg-surface border border-border p-6 rounded-lg shadow-sm">
        <div className="flex justify-between items-center border-b border-border pb-2 mb-4">
          <h2 className="text-xl font-bold text-foreground">Price History</h2>
          <select 
            value={days}
            onChange={(e) => handleTimeframeChange(Number(e.target.value))}
            className="bg-surface border border-border-strong text-foreground rounded p-1 text-sm outline-none"
          >
            <option value={7}>7 Days</option>
            <option value={30}>30 Days</option>
            <option value={365}>1 Year</option>
          </select>
        </div>
        
        {loading ? (
          <div className="h-64 flex items-center justify-center text-muted">Loading chart...</div>
        ) : (
          <SimpleLineChart data={history} />
        )}
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 bg-surface-muted rounded border border-border">
      <div className="text-sm text-muted">{label}</div>
      <div className="text-lg font-semibold text-foreground">{value}</div>
    </div>
  );
}

function SimpleLineChart({ data }: { data: PriceHistory[] }) {
  if (!data || data.length === 0) return <div className="h-64 flex items-center justify-center text-muted">No data available</div>;

  const prices = data.map(d => d.price);
  const minPrice = Math.min(...prices) * 0.98; // Add 2% padding below
  const maxPrice = Math.max(...prices) * 1.02; // Add 2% padding above
  
  const width = 800;
  const height = 250;
  
  const getCoordinates = (index: number, price: number) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((price - minPrice) / (maxPrice - minPrice)) * height;
    return `${x},${y}`;
  };

  const points = data.map((d, i) => getCoordinates(i, d.price)).join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-64">
        {/* Y-Axis lines */}
        <line x1="0" y1={height/2} x2={width} y2={height/2} stroke="currentColor" className="text-border" strokeDasharray="4" />
        <line x1="0" y1={height} x2={width} y2={height} stroke="currentColor" className="text-border" />
        
        {/* Data Line */}
        <polyline 
          fill="none" 
          stroke="#2563eb" 
          strokeWidth="3" 
          points={points} 
          className="drop-shadow-sm"
        />
      </svg>
      <div className="flex justify-between text-xs text-muted mt-2">
        <span>{data[0]?.date}</span>
        <span>{data[Math.floor(data.length / 2)]?.date}</span>
        <span>{data[data.length - 1]?.date}</span>
      </div>
    </div>
  );
}