import { useSyncExternalStore } from "react";
import { parseTheme } from "./theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Whether the page is shown in dark colours, by the visitor's choice or else by the device. */
export function useDarkMode(): boolean {
  return useSyncExternalStore(subscribe, isDark, () => false);
}

function isDark(): boolean {
  const theme = parseTheme(document.documentElement.dataset.theme);
  return theme === "system"
    ? window.matchMedia(DARK_QUERY).matches
    : theme === "dark";
}

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DARK_QUERY);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributeFilter: ["data-theme"],
  });
  query.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    query.removeEventListener("change", onChange);
  };
}
