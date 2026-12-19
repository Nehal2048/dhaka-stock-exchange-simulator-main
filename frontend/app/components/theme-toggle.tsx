"use client";

import { useRef, useSyncExternalStore, type KeyboardEvent } from "react";
import "./theme-toggle.css";
import { getResolvedTheme, setThemeChoice, subscribeToTheme } from "@/lib/theme";

const options = [
  { value: "light", label: "Day", icon: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> },
  { value: "dark", label: "Night", icon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /> },
] as const;

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeToTheme, getResolvedTheme, () => "light" as const);
  const controls = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKey(event: KeyboardEvent, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft": case "ArrowRight": case "ArrowUp": case "ArrowDown": next = 1 - index; break;
      case "Home": next = 0; break;
      case "End": next = 1; break;
      default: return;
    }
    event.preventDefault();
    setThemeChoice(options[next].value);
    controls.current[next]?.focus();
  }

  return <div role="radiogroup" aria-label="Color theme" className="dse-theme-toggle">
    {options.map((option, index) => <button key={option.value} type="button" role="radio"
      ref={node => { controls.current[index] = node; }}
      data-choice={option.value} aria-checked={theme === option.value} tabIndex={theme === option.value ? 0 : -1}
      className="dse-theme-option" onClick={() => setThemeChoice(option.value)} onKeyDown={event => handleKey(event, index)}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{option.icon}</svg>
      {option.label}
    </button>)}
  </div>;
}
