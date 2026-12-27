import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, strToU8, zipSync } from "fflate";
import h5wasm, { File } from "h5wasm/node";
import type { ClimateLimits } from "@/sources/dwd-grid";

/** Small grids of 4 × 3 cells. Munich (48.1402, 11.56) lies in row 1, column 1 of all of them. */
export const SMALL: ClimateLimits = {
  sun: { columns: 4, rows: 3, minCells: 10 },
  precipitation: { columns: 4, rows: 3, minCells: 10 },
  wind: { columns: 4, rows: 3, minCells: 10 },
};

type Rows = (number | string)[][];

export const fill = (value: number): Rows =>
  Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => value));

const text = (rows: Rows) =>
  rows.map((cells) => cells.join(" ")).join("\r\n") + "\r\n";

export const sunText = (rows: Rows) =>
  [
    "[header]",
    "Titel_1=Globalstrahlung",
    "Titel_2=j\u00e4hrliche Summe",
    "Werte_keineDaten=-999",
    "[ASCII-Raster-Format]",
    "NCOLS 4",
    "NROWS 3",
    "XLLCORNER 3689000",
    "YLLCORNER 5335000",
    "CELLSIZE 1000",
    "NODATA_VALUE -999",
    text(rows),
  ].join("\r\n");

export const sunZip = (rows: Rows) =>
  zipSync({
    "readme.pdf": new Uint8Array(3),
    "grid.asc": strToU8(sunText(rows), true),
  });

export const precipitationGzip = (rows: Rows) =>
  gzipSync(
    strToU8(
      [
        "ncols 4",
        "nrows 3",
        "xllcorner 3689100.5",
        "yllcorner 5335000.6",
        "cellsize 1000",
        "nodata_value -999",
        text(rows),
      ].join("\n"),
    ),
  );

/** A month of hourly wind like those of the DWD: 0.1 m/s, rows from the south, -9999 for gaps. */
export async function windFile(
  hours: number,
  valueAt: (hour: number, rowFromSouth: number, column: number) => number,
): Promise<Uint8Array<ArrayBuffer>> {
  await h5wasm.ready;
  const folder = mkdtempSync(join(tmpdir(), "wind-fixture-"));
  const path = join(folder, "month.nc");
  try {
    const file = new File(path, "w");
    const values = new Int32Array(hours * 12);
    for (let hour = 0; hour < hours; hour++) {
      for (let row = 0; row < 3; row++) {
        for (let column = 0; column < 4; column++) {
          values[hour * 12 + row * 4 + column] = valueAt(hour, row, column);
        }
      }
    }
    file.create_dataset({
      name: "X",
      data: new Float32Array([4111500, 4112500, 4113500, 4114500]),
    });
    file.create_dataset({
      name: "Y",
      data: new Float32Array([2385500, 2386500, 2387500]),
    });
    file.create_dataset({
      name: "sfcWind",
      data: values,
      shape: [hours, 3, 4],
      chunks: [1, 3, 4],
      compression: "gzip",
    });
    file.close();
    return new Uint8Array(readFileSync(path));
  } finally {
    rmSync(folder, { recursive: true });
  }
}
