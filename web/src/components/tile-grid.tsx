"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { store, useStored } from "./stored";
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
  const layout = parseTileLayout(useStored(TILE_STORAGE_KEY));
  const shown = layout.order.filter(
    (key) => editing || !layout.hidden.includes(key),
  );
  const save = (next: TileLayout) =>
    store(TILE_STORAGE_KEY, JSON.stringify(next));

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
          <button type="button" onClick={() => store(TILE_STORAGE_KEY, null)}>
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
