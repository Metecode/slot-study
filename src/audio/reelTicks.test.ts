import { describe, expect, it } from "vitest";

import { TICK_MIN_GAP_MS } from "../domain/motion";
import { shouldPlayTick } from "./reelTicks";

describe("shouldPlayTick", () => {
  it("ilk tık her zaman çalar", () => {
    expect(shouldPlayTick(0, null)).toBe(true);
  });

  it("sınırdan önce gelen tık atlanır", () => {
    expect(shouldPlayTick(1000 + TICK_MIN_GAP_MS - 1, 1000)).toBe(false);
  });

  it("tam sınırda ya da sonra gelen tık çalar", () => {
    expect(shouldPlayTick(1000 + TICK_MIN_GAP_MS, 1000)).toBe(true);
    expect(shouldPlayTick(1100, 1000)).toBe(true);
  });

  it("varsayılan sınır 38ms", () => {
    expect(TICK_MIN_GAP_MS).toBe(38);
  });

  it("özel sınır verilebilir", () => {
    expect(shouldPlayTick(1040, 1000, 50)).toBe(false);
    expect(shouldPlayTick(1050, 1000, 50)).toBe(true);
  });
});
