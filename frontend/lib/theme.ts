// Light / dark / system theme. The chosen option is saved in localStorage and applied
// as data-theme="light" | "dark" on <html>; globals.css picks the colors from that.

export type ThemeChoice = "light" | "dark" | "system";

export const THEME_KEY = "dse.theme";

// Runs in <head> before the page is painted (see app/layout.tsx), so there is no flash
// of the wrong theme. Keep its logic in sync with applyTheme below.
export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light")}catch(e){}})()`;

const listeners = new Set<() => void>();

export function getThemeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

export function getResolvedTheme(): "light" | "dark" {
  const choice = getThemeChoice();
  const dark =
    choice === "dark" ||
    (choice === "system" &&
      matchMedia("(prefers-color-scheme: dark)").matches);
  return dark ? "dark" : "light";
}

function applyTheme() {
  document.documentElement.setAttribute("data-theme", getResolvedTheme());
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage blocked (e.g. private mode): the theme still changes for this page.
  }
  applyTheme();
  listeners.forEach((notify) => notify());
}

// For useSyncExternalStore: re-render when the choice changes, and follow the OS
// setting live while "system" is selected.
export function subscribeToTheme(notify: () => void) {
  listeners.add(notify);
  const media = matchMedia("(prefers-color-scheme: dark)");
  const onSystemChange = () => {
    if (getThemeChoice() === "system") {
      applyTheme();
      notify();
    }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_KEY) {
      applyTheme();
      notify();
    }
  };
  media.addEventListener("change", onSystemChange);
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    media.removeEventListener("change", onSystemChange);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}
