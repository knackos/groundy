import { expect, test } from "vitest";
import { project } from "./projection";

// Expected values calculated with the library proj4.
test.each([
  ["Munich", 48.1402, 11.56, [3690592.4, 5336749.0], [4112222.1, 2386502.9]],
  ["Berlin", 52.5186, 13.3762, [3797060.5, 5829620.4], [4221322.0, 2860796.4]],
  ["Kiel", 54.3233, 10.1394, [3574205.6, 6022061.6], [4008775.1, 3049904.3]],
  ["Aachen", 50.775, 6.08, [3294124.4, 5630680.8], [3733126.9, 2675468.9]],
  ["Görlitz", 51.15, 14.98, [3918338.4, 5685363.9], [4336227.3, 2720006.5]],
] as const)("finds %s in both systems", (_, lat, lon, gk3, lcc) => {
  for (const [projection, [x, y]] of [
    ["gk3", gk3],
    ["lcc", lcc],
  ] as const) {
    const at = project({ lat, lon }, projection);
    expect(Math.abs(at.x - x)).toBeLessThan(1);
    expect(Math.abs(at.y - y)).toBeLessThan(1);
  }
});
