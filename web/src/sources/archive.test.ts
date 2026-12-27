import { strToU8, zipSync } from "fflate";
import { expect, test } from "vitest";
import { fixtureBytes, HTML } from "../../test/regional-fixtures";
import { readSheet, unzip } from "./archive";
import { SourceFormatError } from "./format";

const workbook = (rows: string) =>
  zipSync({
    "xl/workbook.xml": strToU8(
      '<workbook><sheets><sheet r:id="rId2" sheetId="1" name="A &amp; B"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<Relationships><Relationship Target="worksheets/sheet7.xml" Id="rId2"/></Relationships>',
    ),
    "xl/sharedStrings.xml": strToU8(
      "<sst><si><t>x</t></si><si><r><t>Kreis</t></r><r><t> &lt;1&gt;</t></r></si></sst>",
    ),
    "xl/worksheets/sheet7.xml": strToU8(
      `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
    ),
  });

test("reads a sheet of a real file by its name", () => {
  const rows = readSheet(
    fixtureBytes("regional/districts.xlsx"),
    "Kreisfreie Städte u. Landkreise",
  );
  const kiel = rows.find((row) => row.get("A") === "01002");
  expect(kiel?.get("C")).toBe("Kiel, Landeshauptstadt");
  expect(kiel?.get("D")).toBe("DEF02");
});

test("keeps the column of a value when cells before it are missing", () => {
  const rows = readSheet(
    workbook(
      '<row r="1"/><row r="2"><c r="B2" s="3"/><c r="AA2" t="s"><v>1</v></c><c r="AB2"><f>1+1</f><v>2</v></c><c r="AC2" t="inlineStr"><is><t>in</t></is></c></row>',
    ),
    "A & B",
  );
  expect(rows.map((row) => Object.fromEntries(row))).toEqual([
    {},
    { AA: "Kreis <1>", AB: "2", AC: "in" },
  ]);
});

test("a missing sheet is a format error", () => {
  expect(() => readSheet(workbook(""), "C")).toThrow(SourceFormatError);
});

test("an HTML page instead of a ZIP is a format error", () => {
  expect(() => unzip(HTML)).toThrow(SourceFormatError);
  expect(() => readSheet(HTML, "A")).toThrow(SourceFormatError);
});
