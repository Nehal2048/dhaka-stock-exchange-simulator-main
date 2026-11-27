import type { ReactNode } from "react";

// Temporary box for pages that are planned but not built yet. Delete it from your page when you build it.
export function ComingSoon({
  feature,
  owner,
  sprint = 1,
  children,
}: {
  feature: string;
  owner: string;
  sprint?: number;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-border-strong p-8 text-center">
      <p className="font-medium">{feature}</p>
      <p className="mt-1 text-sm text-muted">
        Coming in Sprint {sprint} · {owner}
      </p>
      {children}
    </div>
  );
}
