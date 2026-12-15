/*
  Makarayı aşağı çeker; parmağı kaldırmaz. Dokunma olayları CDP'den:
  Playwright'ın touchscreen'i yalnızca dokunup kaldırabiliyor.
*/

const BAY = "[data-rows]";

/** Sayfada çalışır: her şeridin duruşundan kaç px aşağıda olduğu, ipucu, gösterge. */
export function readPull() {
  const reels = [...document.querySelectorAll('[data-rows] [class*="strip"]')].map((strip) => {
    const shift = Number(/-?[\d.]+(?=%)/.exec(strip.style.transform)?.[0] ?? 0);
    const rows = strip.children.length;
    const rowHeight = strip.offsetHeight / rows;
    return Math.round((rows - 3 + (shift / 100) * rows) * rowHeight * 10) / 10;
  });
  const hintRow = document.querySelector("[data-idle]");
  const fill = hintRow.querySelector('[class*="pullFill"]');
  return {
    reels,
    hint: hintRow.querySelector('[data-shown="true"]').textContent,
    progress: new DOMMatrix(getComputedStyle(fill).transform).a,
    hintTop: hintRow.getBoundingClientRect().top,
    hintHeight: hintRow.getBoundingClientRect().height,
  };
}

/** type: "touch" | "mouse". move(dy) başlangıçtan mutlak uzaklığa götürür. */
export async function grabReel(page, type) {
  const box = await page.locator(BAY).boundingBox();
  const x = box.x + box.width / 4;
  const y = box.y + 20;
  let at = 0;

  if (type === "mouse") {
    await page.mouse.move(x, y);
    await page.mouse.down();
    return {
      move: (dy) => page.mouse.move(x, y + dy, { steps: 6 }),
      release: () => page.mouse.up(),
    };
  }

  const cdp = await page.context().newCDPSession(page);
  const send = (kind, points) => cdp.send("Input.dispatchTouchEvent", { type: kind, touchPoints: points });
  await send("touchStart", [{ x, y }]);
  return {
    async move(dy) {
      const from = at;
      for (let i = 1; i <= 6; i += 1) await send("touchMove", [{ x, y: y + from + ((dy - from) * i) / 6 }]);
      at = dy;
    },
    release: () => send("touchEnd", []),
    cancel: () => send("touchCancel", []),
  };
}
