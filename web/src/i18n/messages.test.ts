import { expect, test } from "vitest";
import messages from "../../messages/de.json";

test("the German texts name the app and carry the disclaimer", () => {
  expect(messages).toMatchObject({
    app: { title: "Groundy" },
    disclaimer: "Keine Anlage- oder Kaufberatung.",
  });
});
