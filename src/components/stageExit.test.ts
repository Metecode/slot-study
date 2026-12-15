import { describe, expect, it } from "vitest";

import { exitStepOf } from "./stageExit";

describe("exitStepOf", () => {
  it("değerlendirmeden sonra sonuç ekranı okunacak kadar durur", () => {
    expect(exitStepOf("result", "idle")).toBe("hold");
  });

  it("yeni dönüş başlayınca beklemez", () => {
    expect(exitStepOf("result", "spinning")).toBe("fade");
    expect(exitStepOf("result", "answering")).toBe("fade");
  });

  it("soru kartı ve boş sahne hiç beklemez", () => {
    expect(exitStepOf("question", "evaluated")).toBe("fade");
    expect(exitStepOf(null, "answering")).toBe("fade");
  });
});
