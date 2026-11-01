"use client";

import { useSyncExternalStore } from "react";
import {
  getThemeChoice,
  setThemeChoice,
  subscribeToTheme,
  type ThemeChoice,
} from "@/lib/theme";

const options: { value: ThemeChoice; label: string; icon: React.ReactNode }[] =
  [
    {
      value: "light",
      label: "Light theme",
      icon: (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ),
    },
    {
      value: "dark",
      label: "Dark theme",
      icon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />,
    },
  ];

export function ThemeToggle() {
  const choice = useSyncExternalStore(
    subscribeToTheme,
    getThemeChoice,
    () => "system" as const, // server render; corrected right after hydration
  );

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="inline-flex rounded-lg border border-border-strong bg-surface p-0.5"
    >
      {options.map((option) => {
        const active = choice === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.label}
            title={option.label}
            onClick={() => setThemeChoice(option.value)}
            className={`rounded-md p-1.5 transition ${
              active
                ? "bg-surface-muted text-foreground"
                : "text-muted hover:text-foreground"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              {option.icon}
            </svg>
          </button>
        );
      })}
    </div>
  );
}
