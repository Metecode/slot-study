import { describe, expect, it } from "vitest";

import { legalPagePath, legalPageUrl } from "./legalPages";

describe("legalPages", () => {
  it("Türkçe kökte, İngilizce /en altında", () => {
    expect(legalPagePath("terms", "tr")).toBe("/terms");
    expect(legalPagePath("terms", "en")).toBe("/terms/en");
    expect(legalPagePath("privacy", "tr")).toBe("/privacy");
    expect(legalPagePath("privacy", "en")).toBe("/privacy/en");
  });

  it("tam adres canlı siteye gider", () => {
    expect(legalPageUrl("terms", "tr")).toBe("https://slot.meteucar.com/terms");
    expect(legalPageUrl("privacy", "en")).toBe("https://slot.meteucar.com/privacy/en");
  });
});
