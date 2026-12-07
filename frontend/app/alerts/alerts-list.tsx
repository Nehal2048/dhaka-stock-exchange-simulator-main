// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
// Fetch the alerts, display them, and handle the "Mark as read" and "Delete" actions
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { alertsApi, PriceAlert } from "../../lib/alerts-api";

export function AlertsList() {
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchAlerts() {
      try {
        const data = await alertsApi.getAll();
        setAlerts(data);
      } catch (err) {
        setError("Failed to load alerts.");
      } finally {
        setLoading(false);
      }
    }
    fetchAlerts();
  }, []);

  const handleMarkRead = async (id: number) => {
    try {
      await alertsApi.markRead(id);
      setAlerts(alerts.map((a) => (a.id === id ? { ...a, read: true } : a)));
      // Instantly tell the notification bell to update its badge
      window.dispatchEvent(new Event("alerts-updated"));
    } catch (err) {
      alert("Failed to mark as read");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this alert?")) return;
    try {
      await alertsApi.delete(id);
      setAlerts(alerts.filter((a) => a.id !== id));
      // Instantly tell the notification bell to update its badge
      window.dispatchEvent(new Event("alerts-updated"));
    } catch (err) {
      alert("Failed to delete alert");
    }
  };

  if (loading) return <p className="text-muted text-sm">Loading alerts...</p>;
  if (error) return <p className="p-3 bg-danger-bg text-danger text-sm rounded">{error}</p>;
  if (alerts.length === 0) return <p className="text-muted text-sm">You have no active price alerts.</p>;

  return (
    <div className="space-y-4">
      {alerts.map((alert) => {
        const isUnreadTrigger = alert.triggered && !alert.read;
        return (
          <div
            key={alert.id}
            className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border ${
              isUnreadTrigger ? "bg-primary/5 border-primary" : "bg-surface border-border"
            }`}
          >
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Link href={`/companies/${alert.symbol}`} className="font-semibold text-link hover:underline">
                  {alert.symbol}
                </Link>
                <span className="text-muted text-sm">{alert.name}</span>
                {isUnreadTrigger && (
                  <span className="bg-primary text-primary-foreground text-xs px-2 py-0.5 rounded-full font-medium">
                    Triggered
                  </span>
                )}
              </div>
              <p className="text-sm text-foreground">
                Target: <strong>৳{alert.targetPrice}</strong> ({alert.direction}) — Current: ৳{alert.lastPrice ?? "N/A"}
              </p>
              {alert.triggeredAt && (
                <p className="text-xs text-muted mt-1">
                  Triggered on {new Date(alert.triggeredAt).toLocaleString()}
                </p>
              )}
            </div>

            <div className="flex items-center gap-4 mt-4 sm:mt-0">
              {isUnreadTrigger && (
                <button
                  onClick={() => handleMarkRead(alert.id)}
                  className="text-sm text-primary hover:underline font-medium"
                >
                  Mark as read
                </button>
              )}
              <button
                onClick={() => handleDelete(alert.id)}
                className="text-sm text-danger hover:underline font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}