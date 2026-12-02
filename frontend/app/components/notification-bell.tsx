"use client";

// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
// API calls: lib/alerts-api.ts (alertsApi.unreadCount) · Already placed in the site header,
// next to the profile icon. Build the feature inside this component (e.g. a badge with the
// number of unread triggered alerts, or a short list on click) so the header doesn't need
// editing. For now it only links to /alerts.
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NotificationBell() {
  const current = usePathname() === "/alerts";
  return (
    <Link
      href="/alerts"
      aria-label="Price alerts"
      title="Price alerts"
      aria-current={current ? "page" : undefined}
      className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition ${
        current
          ? "border-primary text-foreground"
          : "border-border-strong text-muted hover:border-primary hover:text-foreground"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
    </Link>
  );
}
