"use client";

import { useTranslations } from "next-intl";
import { Choice } from "./choice";
import { THEME_COOKIE, THEMES, type Theme } from "./theme";
import { useDarkMode } from "./use-dark-mode";

const YEAR_SECONDS = 365 * 24 * 60 * 60;

export function ThemeSwitch() {
  const t = useTranslations("theme");
  const dark = useDarkMode();
  return (
    <Choice
      legend={t("legend")}
      options={THEMES.map((value) => [value, t(value)])}
      value={dark ? "dark" : "light"}
      onChange={apply}
    />
  );
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
}
