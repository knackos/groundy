export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** Kept in a cookie, so that the server already sends the page in the chosen colours. */
export const THEME_COOKIE = "groundy_theme";

/** `undefined` until the visitor chooses; the page then follows the device. */
export function parseTheme(raw: string | undefined): Theme | undefined {
  return THEMES.find((theme) => theme === raw);
}
