import { strFromU8, unzipSync } from "fflate";
import { SourceFormatError } from "./format";

/** The files of a ZIP archive by name. */
export function unzip(body: Uint8Array): Map<string, Uint8Array> {
  try {
    return new Map(Object.entries(unzipSync(body)));
  } catch {
    throw new SourceFormatError("the answer is not a ZIP archive");
  }
}

/**
 * The rows of an XLSX sheet, each as column letter -> text. Empty cells are left out of the file,
 * so a value can only be placed by its letter. Numbers keep the notation of the file.
 */
export function readSheet(
  body: Uint8Array,
  sheet: string,
): Map<string, string>[] {
  const files = unzip(body);
  const xml = (name: string) => {
    const file = files.get(name);
    if (!file) throw new SourceFormatError(`${name} is missing in the file`);
    return strFromU8(file);
  };

  const id = elements(xml("xl/workbook.xml"), "sheet").find(
    ({ attributes }) => attribute(attributes, "name") === sheet,
  );
  if (!id) throw new SourceFormatError(`the sheet "${sheet}" is missing`);
  const relation = elements(
    xml("xl/_rels/workbook.xml.rels"),
    "Relationship",
  ).find(
    ({ attributes }) =>
      attribute(attributes, "Id") === attribute(id.attributes, "r:id"),
  );
  const target = attribute(relation?.attributes ?? "", "Target") ?? "";
  const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;

  const strings = files.has("xl/sharedStrings.xml")
    ? elements(xml("xl/sharedStrings.xml"), "si").map((item) =>
        textOf(item.content),
      )
    : [];
  return elements(xml(path), "row").map(
    (row) =>
      new Map(
        elements(row.content, "c").flatMap(({ attributes, content }) => {
          const column = /^[A-Z]+/.exec(attribute(attributes, "r") ?? "")?.[0];
          const text = cellText(attribute(attributes, "t"), content, strings);
          return column && text !== undefined ? [[column, text] as const] : [];
        }),
      ),
  );
}

function cellText(
  type: string | undefined,
  content: string,
  strings: string[],
): string | undefined {
  if (type === "inlineStr") return textOf(content);
  const value = elements(content, "v")[0]?.content;
  if (value === undefined) return undefined;
  return type === "s" ? strings[Number(value)] : decode(value);
}

type Element = { attributes: string; content: string };

/** Enough XML for the regular files that spreadsheet programs write; elements must not nest in themselves. */
function elements(xml: string, name: string): Element[] {
  const pattern = new RegExp(
    `<${name}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${name}>)`,
    "g",
  );
  return Array.from(
    xml.matchAll(pattern),
    ([, attributes = "", content = ""]) => ({ attributes, content }),
  );
}

function attribute(attributes: string, name: string): string | undefined {
  const value = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1];
  return value === undefined ? undefined : decode(value);
}

/** Text can be split into several runs with different formatting. */
const textOf = (xml: string) =>
  elements(xml, "t")
    .map((run) => decode(run.content))
    .join("");

const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  amp: "&",
};

const decode = (text: string) =>
  text.replace(
    /&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi,
    (entity, hex?: string, decimal?: string, name?: string) => {
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      if (decimal) return String.fromCodePoint(Number(decimal));
      return ENTITIES[name ?? ""] ?? entity;
    },
  );
