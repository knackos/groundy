"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import {
  moveTile,
  parseTileLayout,
  TILE_STORAGE_KEY,
  toggleTile,
  type TileKey,
  type TileLayout,
} from "./tile-layout";

/** Arranges the tiles as the visitor chose. The layout is kept in this browser only. */
export function TileGrid({ tiles }: { tiles: Record<TileKey, ReactNode> }) {
  const t = useTranslations("tiles");
  const name = useTranslations("indicators");
  const [editing, setEditing] = useState(false);
  const layout = parseTileLayout(
    useSyncExternalStore(subscribe, readStored, () => null),
  );
  const shown = layout.order.filter(
    (key) => editing || !layout.hidden.includes(key),
  );
  const save = (next: TileLayout) => store(JSON.stringify(next));

  const move = (key: TileKey, step: -1 | 1, button: HTMLButtonElement) => {
    save(moveTile(layout, key, step));
    // Moving the tile in the page can take the focus away from the button.
    requestAnimationFrame(() => button.focus());
  };

  return (
    <>
      <p className="tile-actions">
        <button type="button" onClick={() => setEditing(!editing)}>
          {editing ? t("done") : t("edit")}
        </button>
        {editing && (
          <button type="button" onClick={() => store(null)}>
            {t("reset")}
          </button>
        )}
      </p>
      <ul className="tile-grid">
        {shown.map((key, i) => {
          const hidden = layout.hidden.includes(key);
          const label = { name: name(key) };
          return (
            <li key={key} className={hidden ? "tile tile-hidden" : "tile"}>
              {editing && (
                <div className="tile-actions">
                  <button
                    type="button"
                    aria-label={t("up", label)}
                    disabled={i === 0}
                    onClick={(event) => move(key, -1, event.currentTarget)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={t("down", label)}
                    disabled={i === shown.length - 1}
                    onClick={(event) => move(key, 1, event.currentTarget)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={t(hidden ? "show" : "hide", label)}
                    onClick={() => save(toggleTile(layout, key))}
                  >
                    {t(hidden ? "showShort" : "hideShort")}
                  </button>
                </div>
              )}
              {tiles[key]}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const listeners = new Set<() => void>();
/** Used when the browser blocks storage: the layout then lasts until the page is closed. */
let unsaved: string | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changes in other tabs
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readStored(): string | null {
  try {
    return localStorage.getItem(TILE_STORAGE_KEY) ?? unsaved;
  } catch {
    return unsaved;
  }
}

function store(raw: string | null) {
  unsaved = null;
  try {
    if (raw === null) localStorage.removeItem(TILE_STORAGE_KEY);
    else localStorage.setItem(TILE_STORAGE_KEY, raw);
  } catch {
    unsaved = raw;
  }
  for (const listener of listeners) listener();
}
