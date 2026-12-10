import { useEffect } from "react";

const isTyping = (e: KeyboardEvent) => (e.target as HTMLElement).closest("input, textarea, [contenteditable=true]") !== null;

/** ⌘K / Ctrl+K opens the palette, "?" the shortcuts sheet. */
export function useGlobalKeys(openPalette: () => void, openHelp: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        openPalette();
      } else if (e.key === "?" && !isTyping(e)) {
        openHelp();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openPalette, openHelp]);
}
