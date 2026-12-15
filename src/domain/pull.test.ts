import { describe, expect, it } from "vitest";

import { PULL_MAX_PX } from "./motion";
import { isPullArmed, pullDistance, pullOffsetPx, pullProgress } from "./pull";

/** Dar ekrandaki --row; şerit bundan fazla kaymamalı (üstte tek yedek satır var). */
const SMALLEST_ROW_PX = 56;

describe("pullDistance", () => {
  it("yukarı çekme 0, üst sınırın ötesi sınır", () => {
    expect(pullDistance(-40)).toBe(0);
    expect(pullDistance(35)).toBe(35);
    expect(pullDistance(1000)).toBe(PULL_MAX_PX);
  });
});

describe("pullOffsetPx", () => {
  it("0.32 direnç", () => {
    expect(pullOffsetPx(100)).toBeCloseTo(32, 10);
  });

  it("en uzun çekmede bile şerit bir satırdan az kayar", () => {
    expect(pullOffsetPx(PULL_MAX_PX)).toBeLessThan(SMALLEST_ROW_PX);
  });
});

describe("eşik", () => {
  it("70 px'te dolar ve kurulur, öncesinde değil", () => {
    expect(pullProgress(35)).toBeCloseTo(0.5, 10);
    expect(pullProgress(69)).toBeLessThan(1);
    expect(isPullArmed(69)).toBe(false);
    expect(pullProgress(70)).toBe(1);
    expect(isPullArmed(70)).toBe(true);
    expect(pullProgress(PULL_MAX_PX)).toBe(1);
  });
});
