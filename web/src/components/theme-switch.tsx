"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Choice } from "./choice";
import { THEME_COOKIE, THEMES, type Theme } from "./theme";

const YEAR_SECONDS = 365 * 24 * 60 * 60;

export function ThemeSwitch({ initial }: { initial: Theme }) {
  const t = useTranslations("theme");
  const [theme, setTheme] = useState(initial);
  return (
    <Choice
      legend={t("legend")}
      options={THEMES.map((value) => [value, t(value)])}
      value={theme}
      onChange={(value) => {
        setTheme(value);
        apply(value);
      }}
    />
  );
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
}
