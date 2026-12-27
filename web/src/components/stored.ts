import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** Used when the browser blocks storage: the choice then lasts until the page is closed. */
const unsaved = new Map<string, string>();

/** A choice kept in this browser only; `null` on the server and if nothing is stored. */
export function useStored(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
}

export function store(key: string, raw: string | null) {
  unsaved.delete(key);
  try {
    if (raw === null) localStorage.removeItem(key);
    else localStorage.setItem(key, raw);
  } catch {
    if (raw !== null) unsaved.set(key, raw);
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changes in other tabs
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string): string | null {
  const kept = unsaved.get(key);
  if (kept !== undefined) return kept;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
