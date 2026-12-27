export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** Kept in a cookie, so that the server already sends the page in the chosen colours. */
export const THEME_COOKIE = "groundy_theme";

export function parseTheme(raw: string | undefined): Theme {
  return THEMES.find((theme) => theme === raw) ?? "system";
}
