import { expect, test } from "vitest";
import type { ReasonTexts } from "@/components/indications";
import messages from "../../messages/de.json";

test("the German texts name the app and carry the disclaimer", () => {
  expect(messages).toMatchObject({
    app: { title: "Groundy" },
    disclaimer: "Keine Anlage- oder Kaufberatung.",
  });
});

test("every reason in the overview has a text", () => {
  // The type check compares the keys, because the keys of messages are not typed.
  const reasons: ReasonTexts = messages.overview.reasons;
  const texts = Object.values(reasons).flatMap((reason) =>
    typeof reason === "string" ? [reason] : Object.values(reason),
  );
  expect(texts.length).toBeGreaterThan(0);
  for (const text of texts) expect(text).toMatch(/\S/);
});
