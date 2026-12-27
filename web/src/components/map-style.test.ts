import { expect, test } from "vitest";
import { nearestPoint } from "@/domain/geo";
import { circle, styleUrl } from "./map-style";

test("every corner of the circle is 1000 m away", () => {
  const centre = { lat: 48.14, lon: 11.56 };
  const corners = circle(centre, 1000);
  expect(corners).toHaveLength(65);
  expect(corners[0]).toEqual(corners.at(-1));
  for (const at of corners) {
    const { metres } = nearestPoint(centre, { type: "point", at });
    expect(Math.abs(metres - 1000)).toBeLessThan(2);
  }
});

test("light and dark have their own style", () => {
  const folder = "https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/";
  expect(styleUrl(false)).toBe(`${folder}bm_web_gry.json`);
  expect(styleUrl(true)).toBe(`${folder}bm_web_drk.json`);
});
