import { describe, expect, it } from "vitest";

import { isFreeSpacePress } from "./spaceKey";

/** Test ortamında DOM yok; closest'in seçicide verilen etiketi bulduğu öğe. */
function element(tag: string | null): EventTarget {
  const closest = (selector: string) =>
    selector.split(",").some((part) => part.trim().replace(/\[.*/, "") === tag) ? {} : null;
  return { closest } as unknown as EventTarget;
}

function press(over: Partial<Parameters<typeof isFreeSpacePress>[0]> = {}) {
  return {
    code: "Space",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    defaultPrevented: false,
    target: element(null),
    ...over,
  };
}

describe("isFreeSpacePress", () => {
  it("odak sayfadayken makinenin", () => {
    expect(isFreeSpacePress(press())).toBe(true);
    expect(isFreeSpacePress(press({ target: null }))).toBe(true);
  });

  it("yazı alanı, düğme, bağlantı ve diyalog odaktayken karışmaz", () => {
    const taken = ["input", "textarea", "select", "button", "a", "summary", "dialog"].filter((tag) =>
      isFreeSpacePress(press({ target: element(tag) })),
    );
    expect(taken).toEqual([]);
  });

  it("başka tuş, değiştirici tuş ya da işlenmiş olay sayılmaz", () => {
    const wrong = [
      { code: "Enter" },
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
      { shiftKey: true },
      { defaultPrevented: true },
    ].filter((over) => isFreeSpacePress(press(over)));
    expect(wrong).toEqual([]);
  });
});
