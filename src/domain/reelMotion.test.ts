import { describe, expect, it } from "vitest";

import { REEL_OVERSHOOT_ROWS, REEL_TRAVEL_SHARE } from "./motion";
import { reelPosition } from "./reelMotion";

const END = 21;
const STEPS = 1000;
const samples = Array.from({ length: STEPS + 1 }, (_, i) => reelPosition(i / STEPS, END));

describe("reelPosition", () => {
  it("yerinden başlar, tam hedefte biter; aralık dışı zaman uçlara kıstırılır", () => {
    expect(reelPosition(0, END)).toBe(0);
    expect(reelPosition(1, END)).toBe(END);
    expect(reelPosition(-0.5, END)).toBe(0);
    expect(reelPosition(1.5, END)).toBe(END);
  });

  it("sürenin %84'ünde hedefi 0.38 satır aşar", () => {
    expect(REEL_TRAVEL_SHARE).toBe(0.84);
    expect(REEL_OVERSHOOT_ROWS).toBe(0.38);
    expect(reelPosition(REEL_TRAVEL_SHARE, END)).toBeCloseTo(END + 0.38, 10);
    expect(Math.max(...samples)).toBeLessThanOrEqual(END + 0.38 + 1e-9);
  });

  it("aşmaya kadar hep ileri, sonra hep geri gider", () => {
    const turn = REEL_TRAVEL_SHARE * STEPS;
    const wrong = samples.filter((value, i) => {
      if (i === 0) return false;
      const step = value - samples[i - 1];
      return i <= turn ? step < 0 : step > 1e-9;
    });
    expect(wrong).toEqual([]);
  });

  it("geri oturma hedef satırdan çıkmaz: fazladan tık üretmez", () => {
    const settling = samples.slice(REEL_TRAVEL_SHARE * STEPS);
    expect(new Set(settling.map(Math.round))).toEqual(new Set([END]));
  });
});
