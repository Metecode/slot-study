import { describe, expect, it } from "vitest";

import { REEL_BLUR_MAX_PX, REEL_OVERSHOOT_ROWS, REEL_TRAVEL_SHARE } from "./motion";
import { reelBlurPx, reelPosition, reelSpeed } from "./reelMotion";

/** Çekilip bırakılan şerit: bir satırdan biraz geriden başlar. */
const START = 0.2;
const END = 21;
const STEPS = 1000;
const samples = Array.from({ length: STEPS + 1 }, (_, i) => reelPosition(i / STEPS, START, END));

describe("reelPosition", () => {
  it("yerinden başlar, tam hedefte biter; aralık dışı zaman uçlara kıstırılır", () => {
    expect(reelPosition(0, START, END)).toBe(START);
    expect(reelPosition(1, START, END)).toBe(END);
    expect(reelPosition(-0.5, START, END)).toBe(START);
    expect(reelPosition(1.5, START, END)).toBe(END);
  });

  it("sürenin %84'ünde hedefi 0.38 satır aşar", () => {
    expect(REEL_TRAVEL_SHARE).toBe(0.84);
    expect(REEL_OVERSHOOT_ROWS).toBe(0.38);
    expect(reelPosition(REEL_TRAVEL_SHARE, START, END)).toBeCloseTo(END + 0.38, 10);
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

describe("reelSpeed", () => {
  it("konumun sayısal türeviyle aynı", () => {
    const duration = 1600;
    const h = 1e-6;
    const off = [0.1, 0.3, 0.6, 0.8, 0.88, 0.92, 0.97].filter((t) => {
      const numeric = Math.abs(reelPosition(t + h, START, END) - reelPosition(t - h, START, END)) / (2 * h * duration);
      return Math.abs(numeric - reelSpeed(t, START, END, duration)) > 1e-6;
    });
    expect(off).toEqual([]);
  });

  it("aşma noktasında ve duruşta sıfır", () => {
    expect(reelSpeed(REEL_TRAVEL_SHARE, START, END, 1600)).toBeCloseTo(0, 10);
    expect(reelSpeed(1, START, END, 1600)).toBe(0);
  });
});

describe("reelBlurPx", () => {
  it("hızla orantılı, 9 px'te kesilir", () => {
    expect(REEL_BLUR_MAX_PX).toBe(9);
    expect(reelBlurPx(0, 64)).toBe(0);
    expect(reelBlurPx(0.02, 64)).toBeCloseTo(2 * reelBlurPx(0.01, 64), 10);
    expect(reelBlurPx(1, 64)).toBe(9);
  });
});
