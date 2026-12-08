import { useEffect, useSyncExternalStore } from "react";

export type ThemeChoice = "light" | "dark" | "system";
const KEY = "hooklens:theme";
const listeners = new Set<() => void>();
const media = () => window.matchMedia("(prefers-color-scheme: dark)");

export function getChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function resolved(choice: ThemeChoice): "light" | "dark" {
  return choice === "system" ? (media().matches ? "dark" : "light") : choice;
}

function apply(choice: ThemeChoice): void {
  document.documentElement.classList.toggle("dark", resolved(choice) === "dark");
}

export function setChoice(choice: ThemeChoice): void {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* not remembered; still applied for this page */
  }
  apply(choice);
  listeners.forEach((l) => l());
}

/** The current choice, re-rendering on change; follows the OS while on "system". */
export function useTheme(): { choice: ThemeChoice; theme: "light" | "dark" } {
  const choice = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      const m = media();
      m.addEventListener("change", cb);
      return () => {
        listeners.delete(cb);
        m.removeEventListener("change", cb);
      };
    },
    getChoice,
  );
  useEffect(() => apply(choice), [choice]);
  return { choice, theme: resolved(choice) };
}
