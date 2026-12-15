/* ------------------------------------------------------------------ */
/* Çevirme yolları taraması — aşağı çekme ve Boşluk tuşu                */
/*                                                                     */
/*   npm run scan:spin                                                 */
/*                                                                     */
/* Pointer yakalama, touch-action ve odak jsdom'da yok; jestin saf      */
/* kuralları src/components/pullGesture.test.ts'te, burada gerçek        */
/* tarayıcıdaki bağlantısı denenir. Sorun varsa çıkış kodu 1.           */
/*                                                                     */
/* Tarayıcı indirmez: sistemdeki Google Chrome'u kullanır. iOS Safari    */
/* kapsam dışı; orada elle bakılır.                                     */
/* ------------------------------------------------------------------ */

import { chromium } from "playwright-core";
import { createServer } from "vite";

import { grabReel, readPull } from "./lib/pullReel.mjs";
import { spinButton, waitSpinReady } from "./lib/spinButton.mjs";
import { PULL_MAX_PX, PULL_RESISTANCE, PULL_RETURN_MS, PULL_THRESHOLD_PX, REEL_TIMING } from "../src/domain/motion.ts";

let failures = 0;

function check(label, ok, detail = "") {
  if (!ok) failures += 1;
  console.log(`  ${ok ? "✓" : "✗"} ${label}${ok || detail === "" ? "" : `  (${detail})`}`);
}

const answerBox = (page) => page.getByRole("textbox", { name: "Cevabın" });
const near = (a, b) => Math.abs(a - b) < 1;

async function openPage(browser, url, { type, reducedMotion = "no-preference" }) {
  const touch = type === "touch";
  const context = await browser.newContext({
    viewport: { width: 360, height: 780 },
    hasTouch: touch,
    isMobile: touch,
    reducedMotion,
    serviceWorkers: "block",
  });
  await context.route("**/api/**", (route) => route.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  await context.addInitScript(() => {
    window.__vibrations = [];
    navigator.vibrate = (pattern) => window.__vibrations.push(pattern) > 0;
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => check(`sayfa hatası: ${error.message}`, false));
  await page.goto(url);
  await waitSpinReady(page);
  await page.waitForTimeout(300);
  return page;
}

/** Çekme durumu, son kare çizildikten sonra. */
async function pullState(page) {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  return page.evaluate(readPull);
}

async function checkPull(browser, url, type) {
  console.log(type === "touch" ? "Aşağı çekme, dokunma" : "Aşağı çekme, fare");
  const page = await openPage(browser, url, { type });
  const rest = await pullState(page);

  let finger = await grabReel(page, type);
  await finger.move(PULL_THRESHOLD_PX - 20);
  const below = await pullState(page);
  const expected = (PULL_THRESHOLD_PX - 20) * PULL_RESISTANCE;
  check("şerit parmağı dirençle izler", below.reels.every((px) => near(px, expected)), below.reels.join(" / "));
  check("gösterge orantılı dolar", Math.abs(below.progress - (PULL_THRESHOLD_PX - 20) / PULL_THRESHOLD_PX) < 0.02);
  await finger.release();
  await page.waitForTimeout(PULL_RETURN_MS + 100);
  const returned = await pullState(page);
  check("eşik altında yerine döner, çevirmez", returned.reels.every((px) => near(px, 0)) && returned.progress === 0);
  check("eşik altında titreşim yok", (await page.evaluate(() => window.__vibrations.length)) === 0);

  finger = await grabReel(page, type);
  for (const dy of [PULL_MAX_PX / 2, 40, PULL_MAX_PX]) await finger.move(dy);
  const armed = await pullState(page);
  check("eşikte ipucu değişir", armed.hint === "Bırak, çevirsin" && armed.progress === 1, armed.hint);
  check("metin değişince satır kaymaz", armed.hintTop === rest.hintTop && armed.hintHeight === rest.hintHeight);
  // Fareli masaüstünde titreşim kapalı (platformFeatures.haptics).
  const pulses = type === "touch" ? "8" : "";
  check("eşik jest başına bir kez hafif titreşir", (await page.evaluate(() => window.__vibrations.join())) === pulses);

  await page.evaluate(recordFirstSpinFrames);
  const releasedAt = Date.now();
  await finger.release();
  await answerBox(page).waitFor({ timeout: 6000 });
  const took = Date.now() - releasedAt;
  const { durationMs, staggerMs } = REEL_TIMING.full;
  check("bırakınca döner; bırakma dokunuşu dönüşü atlatmaz", took >= durationMs + staggerMs, `${took} ms`);
  const start = await page.evaluate(() => window.__spinStart);
  check("dönüş şeridin bırakıldığı yerden başlar", start.every((s) => s.before === s.after), JSON.stringify(start));

  const touchAction = () => page.evaluate(() => getComputedStyle(document.querySelector("[data-rows]")).touchAction);
  check("cevap yazarken makaranın üstünden kaydırılabilir", (await touchAction()) === "auto");
  finger = await grabReel(page, type);
  await finger.move(PULL_MAX_PX);
  check("cevap yazarken çekilemez", (await pullState(page)).reels.every((px) => near(px, 0)));
  await finger.release();
  await page.context().close();
}

/** Sayfada çalışır: şerit değiştiği karede penceredeki yazıların eski ve yeni yeri. */
function recordFirstSpinFrames() {
  const strips = () => [...document.querySelectorAll('[data-rows] [class*="strip"]')];
  const read = (strip) => {
    const top = strip.parentElement.getBoundingClientRect().top;
    const rowHeight = strip.offsetHeight / strip.children.length;
    return [...strip.children]
      .map((face) => [Math.round(face.getBoundingClientRect().top - top), face.textContent])
      .filter(([y]) => y > -rowHeight && y < rowHeight * 3)
      .map(([y, text]) => `${y}:${text}`)
      .join(" | ");
  };
  const before = strips().map((strip) => ({ text: read(strip), end: strip.style.transform }));
  const step = () => {
    const now = strips();
    if (now.every((strip, i) => strip.style.transform !== before[i].end)) {
      window.__spinStart = now.map((strip, i) => ({ before: before[i].text, after: read(strip) }));
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function checkPullEdges(browser, url) {
  console.log("Aşağı çekme, kenar durumlar");
  let page = await openPage(browser, url, { type: "touch" });
  let finger = await grabReel(page, "touch");
  await finger.move(PULL_MAX_PX);
  await finger.cancel();
  await page.waitForTimeout(PULL_RETURN_MS + 100);
  const cancelled = await pullState(page);
  check("sistem jesti alırsa çevirmez, yerine döner", cancelled.reels.every((px) => near(px, 0)));
  check("iptalden sonra yeniden çevrilebilir", await spinButton(page).isEnabled());
  await page.context().close();

  page = await openPage(browser, url, { type: "touch", reducedMotion: "reduce" });
  finger = await grabReel(page, "touch");
  await finger.move(40);
  check("hareket azaltmada şerit parmağı izler", (await pullState(page)).reels.every((px) => px > 5));
  await finger.release();
  check("hareket azaltmada dönüş anında", (await pullState(page)).reels.every((px) => near(px, 0)));
  finger = await grabReel(page, "touch");
  await finger.move(PULL_MAX_PX);
  await finger.release();
  await answerBox(page).waitFor({ timeout: 500 });
  check("hareket azaltmada sonuç anında", true);
  await page.context().close();
}

async function checkSpace(browser, url) {
  console.log("Boşluk tuşu");
  const page = await openPage(browser, url, { type: "mouse" });
  const spinning = () => page.getByRole("button", { name: "Çevriliyor…" }).count();
  const settings = page.getByRole("button", { name: "Ayarlar" }).last();

  await settings.focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(150);
  check("odaktaki düğmenin Boşluk'una karışmaz", (await spinning()) === 0);
  await settings.evaluate((el) => el.blur());

  await page.setViewportSize({ width: 360, height: 400 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.keyboard.press("Space");
  check("başlangıç ekranında çevirir", (await spinning()) === 1);
  check("çevirirken sayfa kaymaz", (await page.evaluate(() => window.scrollY)) === 0);

  await answerBox(page).waitFor({ timeout: 6000 });
  await answerBox(page).focus();
  await page.keyboard.type("a b");
  check("cevap alanında boşluk yazar", (await answerBox(page).inputValue()) === "a b" && (await spinning()) === 0);

  await page.getByRole("button", { name: "Gönder" }).click();
  await page.getByRole("heading", { name: "Model cevap" }).waitFor();
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => window.scrollY);
  await page.keyboard.press("Space");
  await page.waitForTimeout(400);
  check("sonuç ekranında çevirmez", (await spinning()) === 0 && (await page.getByRole("button", { name: "Biliyordum" }).count()) === 1);
  check("sonuç ekranında sayfayı kaydırır", (await page.evaluate(() => window.scrollY)) > before);

  await page.getByRole("button", { name: "Biliyordum" }).click();
  await waitSpinReady(page);
  await page.waitForTimeout(500);
  await page.keyboard.press("Space");
  await answerBox(page).waitFor({ timeout: 6000 });
  check("değerlendirmeden sonra yeniden çevirir", true);
  await page.context().close();
}

async function main() {
  const server = await createServer({ logLevel: "error", clearScreen: false, server: { port: 5196 } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome" });
  } catch (error) {
    console.error("Google Chrome başlatılamadı; scan:spin sistemdeki Chrome'u kullanır.");
    console.error(`  ${String(error?.message ?? error).split("\n")[0]}`);
    await server.close();
    process.exit(2);
  }

  try {
    await checkPull(browser, url, "touch");
    await checkPull(browser, url, "mouse");
    await checkPullEdges(browser, url);
    await checkSpace(browser, url);
  } finally {
    await browser.close();
    await server.close();
  }

  console.log(failures > 0 ? `\n${failures} sorun.` : "\nÇevirme yolları çalışıyor.");
  process.exitCode = failures > 0 ? 1 : 0;
}

await main();
