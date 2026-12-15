import { describe, expect, it } from "vitest";

import { supportsReelBlur } from "./reelBlur";

const IPHONE = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", maxTouchPoints: 5 };
const IPAD = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 5 };
const MAC = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 0 };
const ANDROID = { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9)", maxTouchPoints: 5 };

describe("supportsReelBlur", () => {
  it("iOS bayrağı kapalıyken yalnızca iPhone ve iPad'de kapanır", () => {
    expect([IPHONE, IPAD, MAC, ANDROID].map((d) => supportsReelBlur(d, false))).toEqual([false, false, true, true]);
  });

  it("iOS bayrağı açıkken her yerde açık", () => {
    expect([IPHONE, IPAD, MAC, ANDROID].every((d) => supportsReelBlur(d, true))).toBe(true);
  });
});
