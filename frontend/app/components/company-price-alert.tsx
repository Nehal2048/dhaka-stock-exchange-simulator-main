// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
// API calls: lib/alerts-api.ts (alertsApi.create) · UML User *-- PriceAlert --* Company.
// "Alert me when this company goes above / below a price" on its page (already placed in
// company-details.tsx). Build the feature inside this component so the company page file
// doesn't need editing.
"use client";

import { useState } from "react";
import { alertsApi, AlertDirection } from "../../lib/alerts-api";

export function CompanyPriceAlert({ symbol }: { symbol: string }) {
  const [targetPrice, setTargetPrice] = useState("");
  const [direction, setDirection] = useState<AlertDirection>("above");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "error" | "success" } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(targetPrice);
    if (isNaN(price) || price <= 0) {
      setMessage({ text: "Please enter a valid price.", type: "error" });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      await alertsApi.create(symbol, price, direction);
      setMessage({ text: "Price alert created successfully!", type: "success" });
      setTargetPrice("");
      window.dispatchEvent(new Event("alerts-updated")); // Tell the bell to check if the new alert triggered immediately
    } catch (err: any) {
      setMessage({ text: err.message || "Failed to create price alert.", type: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold text-foreground">Set Price Alert</h2>
      
      {message && (
        <div className={`mb-4 p-3 text-sm rounded border ${
          message.type === "success" 
            ? "bg-primary/10 text-primary border-primary/20" 
            : "bg-danger-bg text-danger border-danger-border"
        }`}>
          {message.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="direction" className="block text-xs text-muted mb-1 font-medium">Condition</label>
            <select
              id="direction"
              value={direction}
              onChange={(e) => setDirection(e.target.value as AlertDirection)}
              className="w-full bg-background border border-border rounded p-2.5 text-sm text-foreground focus:outline-none focus:border-primary"
              disabled={submitting}
            >
              <option value="above">Alert me when price goes Above (≥)</option>
              <option value="below">Alert me when price drops Below (≤)</option>
            </select>
          </div>
          
          <div className="flex-1">
            <label htmlFor="targetPrice" className="block text-xs text-muted mb-1 font-medium">Target Price (৳)</label>
            <input
              id="targetPrice"
              type="number"
              step="0.01"
              min="0.01"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder="e.g. 150.50"
              className="w-full bg-background border border-border rounded p-2.5 text-sm text-foreground focus:outline-none focus:border-primary"
              disabled={submitting}
              required
            />
          </div>
        </div>

        <button 
          type="submit" 
          disabled={submitting || !targetPrice}
          className="bg-primary text-primary-foreground px-4 py-2.5 rounded text-sm font-medium hover:bg-primary-hover disabled:opacity-50 transition-colors mt-1"
        >
          {submitting ? "Saving..." : "Create Alert"}
        </button>
      </form>
    </section>
  );
}