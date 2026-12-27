import { globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";

const SRC = import.meta.dirname;

/** Every import below `folders`, with relative paths and `@/` resolved to a path below src/. */
function imports(...folders: string[]): { file: string; target: string }[] {
  const files = folders.flatMap((folder) =>
    globSync(`${folder}/**/*.{ts,tsx}`, { cwd: SRC }),
  );
  expect(files.length).toBeGreaterThan(0);
  return files
    .filter((file) => !/\.test\.tsx?$/.test(file))
    .flatMap((file) => {
      const text = readFileSync(join(SRC, file), "utf8");
      const found = text.matchAll(
        /(?:\bfrom|\bimport|\bimport\(|\brequire\()\s*["']([^"']+)["']/g,
      );
      return [...found].map(([, specifier = ""]) => ({
        file,
        target: specifier.startsWith(".")
          ? join(dirname(file), specifier)
          : specifier.replace(/^@\//, ""),
      }));
    });
}

test("pages and components do not touch the database, the import or outside services", () => {
  const forbidden = /^(db|import|location|pg)(\/|$)/;
  expect(
    imports("app", "components").filter(({ target }) => forbidden.test(target)),
  ).toEqual([]);
});

test("everything behind the user interface works without Next.js and React", () => {
  const forbidden = /^(next|next-intl|react|react-dom)(\/|$)/;
  expect(
    imports("domain", "sources", "import", "db", "location").filter(
      ({ target }) => forbidden.test(target),
    ),
  ).toEqual([]);
});
