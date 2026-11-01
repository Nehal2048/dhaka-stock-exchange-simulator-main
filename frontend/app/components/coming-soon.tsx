import type { ReactNode } from "react";

// Temporary box for pages that are planned but not built yet. Delete it from your page when you build it.
export function ComingSoon({
  feature,
  owner,
  children,
}: {
  feature: string;
  owner: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center dark:border-zinc-700">
      <p className="font-medium">{feature}</p>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        Coming in Sprint 1 · {owner}
      </p>
      {children}
    </div>
  );
}
