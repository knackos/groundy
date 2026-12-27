import { expect, test } from "vitest";
import { parseTheme } from "./theme";

test("only known themes are accepted, anything else follows the device", () => {
  expect(parseTheme("light")).toBe("light");
  expect(parseTheme("dark")).toBe("dark");
  for (const raw of [undefined, "", "system", '"><script>']) {
    expect(parseTheme(raw)).toBeUndefined();
  }
});
