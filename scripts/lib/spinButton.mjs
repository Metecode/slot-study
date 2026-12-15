/** Makaranın altındaki düğme. Dönerken adı "Çevriliyor…" olduğu için tam eşleşme. */
export function spinButton(page) {
  return page.getByRole("button", { name: "Çevir", exact: true });
}

/** Düğme görünür ve basılabilir olana kadar bekler. */
export async function waitSpinReady(page) {
  await spinButton(page).waitFor();
  await page.waitForFunction(() =>
    [...document.querySelectorAll("button")].some((b) => b.textContent === "Çevir" && !b.disabled),
  );
}
