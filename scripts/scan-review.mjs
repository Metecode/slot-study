/* ------------------------------------------------------------------ */
/* Duruş ve tekrar taraması — bant, ses, titreşim ve soru kartı         */
/*                                                                     */
/*   npm run scan:review                                               */
/*                                                                     */
/* Depo iki soruyla doldurulur: biri tekrar zamanı gelmiş (kutu 2),     */
/* biri bugün görülmüş. Günün yeni soru hakkı dolu olduğu için ilk      */
/* çekiliş kesin olarak tekrar, değerlendirilince sonraki kesin olarak  */
/* yeni sorudur (domain/drawTiers.ts). Her animasyon modunda ikisi de   */
/* oynatılır; çalan notalar, titreşimler ve CSS animasyonları kaydedilir.*/
/* Sesin nasıl duyulduğunu ölçmez. Sorun varsa çıkış kodu 1.             */
/*                                                                     */
/* Tarayıcı indirmez: sistemdeki Google Chrome'u kullanır.              */
/* ------------------------------------------------------------------ */

import { mkdir } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright-core";
import { createServer } from "vite";

import { spinButton, waitSpinReady } from "./lib/spinButton.mjs";
import { BAND_LOCK_MS, DUE_SOUND, QUESTION_ENTER_MS, STOP_SOUND, WEB_VIBRATION_MS } from "../src/domain/motion.ts";

/** Verilirse tekrar ve yeni soru ekranlarının görüntüsü buraya yazılır. */
const SHOTS_DIR = process.env.SHOTS_DIR;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Duruş sesinin gövdesi, sırayla kategori ve konu. */
const STOP_HZ = STOP_SOUND.map((stop) => stop.body.hz);
const DUE_HZ = DUE_SOUND.map((tone) => tone.hz);
const REVIEW_TEXT = "Tekrar · 2. kutu";
const ACCENT = "rgb(34, 211, 238)";

let failures = 0;

function check(label, ok, detail = "") {
  if (!ok) failures += 1;
  console.log(`  ${ok ? "✓" : "✗"} ${label}${ok || detail === "" ? "" : `  (${detail})`}`);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const answerBox = (page) => page.getByRole("textbox", { name: "Cevabın" });

/** Sayfada, uygulamadan önce çalışır: notaları, titreşimleri ve animasyonları kaydeder. */
function recordFeedback() {
  window.__audioNodes = 0;
  for (const name of ["createGain", "createBufferSource", "createOscillator", "createBiquadFilter", "createBuffer"]) {
    const create = BaseAudioContext.prototype[name];
    BaseAudioContext.prototype[name] = function (...args) {
      window.__audioNodes += 1;
      return create.apply(this, args);
    };
  }
  window.__log = { notes: [], pulses: [], animations: [] };
  navigator.vibrate = (pattern) => window.__log.pulses.push(pattern) > 0;
  const start = OscillatorNode.prototype.start;
  const setValue = AudioParam.prototype.setValueAtTime;
  AudioParam.prototype.setValueAtTime = function (value, time) {
    this.__first ??= value;
    return setValue.call(this, value, time);
  };
  OscillatorNode.prototype.start = function (...args) {
    window.__log.notes.push(this.frequency.__first);
    return start.apply(this, args);
  };
  document.addEventListener(
    "animationstart",
    (event) => {
      const animation = event.target.getAnimations().find((a) => a.animationName === event.animationName);
      window.__log.animations.push({ name: event.animationName, ms: animation?.effect.getTiming().duration });
    },
    true,
  );
}

/** Sayfada çalışır: kaydı uygulamanın kendi depo adaptörüyle yazar. */
async function seedStore({ category, mode, dueAt, now, settings }) {
  const { QUESTIONS } = await import("/src/content/index.ts");
  const { indexedDbAdapter } = await import("/src/platform/storage/indexedDbAdapter.ts");
  const { emptyStore } = await import("/src/domain/progress.ts");
  const { STORE_KEY, STORE_NS } = await import("/src/storage/storeKeys.ts");
  const ids = QUESTIONS.filter((q) => q.category === "docker").map((q) => q.id);
  const record = (questionId, box, at) => ({
    questionId,
    box,
    lastSeenAt: at,
    attempts: [{ at, answer: "", hitCount: 0, totalConcepts: 1, selfRating: 2, passed: false }],
  });
  const store = emptyStore();
  store.progress = { [ids[0]]: record(ids[0], 2, dueAt), [ids[1]]: record(ids[1], 1, now) };
  const categories = [...new Set(QUESTIONS.map((q) => q.category))];
  Object.assign(store.settings, settings, {
    activeCategories: category ? [category] : categories,
    knownCategories: categories,
    initialized: true,
    ...(mode ? { animationMode: mode } : {}),
  });
  await indexedDbAdapter.set(STORE_NS, STORE_KEY, store);
}

async function openSeeded(browser, url, { mode, category = null, reducedMotion = "no-preference", settings = {} }) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 900 },
    hasTouch: true,
    isMobile: true,
    reducedMotion,
    serviceWorkers: "block",
  });
  await context.route("**/api/**", (route) => route.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  await context.addInitScript(recordFeedback);
  const page = await context.newPage();
  page.on("pageerror", (error) => check(`sayfa hatası: ${error.message}`, false));
  await page.goto(url);
  await waitSpinReady(page);
  await page.evaluate(seedStore, {
    mode,
    category,
    settings,
    now: new Date().toISOString(),
    dueAt: new Date(Date.now() - 10 * DAY_MS).toISOString(),
  });
  await page.reload();
  await waitSpinReady(page);
  await page.waitForTimeout(300);
  return page;
}

const bandColors = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-rows] [class*="band"]')].map((band) => getComputedStyle(band).borderTopColor),
  );

/** Çevirir; dönüş başındaki bant rengini, duruştaki durumu ve çalan her şeyi döndürür. */
async function spin(page) {
  await page.evaluate(() => {
    window.__log.notes = [];
    window.__log.pulses = [];
    window.__log.animations = [];
  });
  await spinButton(page).click();
  const atStart = await bandColors(page);
  await answerBox(page).waitFor({ timeout: 6000 });
  await page.waitForTimeout(BAND_LOCK_MS + 300);
  const log = await page.evaluate(() => window.__log);
  return {
    atStart,
    settled: await bandColors(page),
    reviewText: await page.getByText(/^Tekrar · \d\. kutu$/).allTextContents(),
    stops: log.notes.filter((hz) => STOP_HZ.includes(hz)),
    due: log.notes.filter((hz) => DUE_HZ.includes(hz)),
    pulses: log.pulses,
    locks: log.animations.filter((a) => a.name.includes("band-lock")),
    cards: log.animations.filter((a) => a.name.includes("question-in")),
    winnerColors: await page.evaluate(() =>
      [...document.querySelectorAll('[data-rows] [class*="strip"]')].map(
        (strip) => getComputedStyle([...strip.children].findLast((face) => face.className.includes("mid"))).color,
      ),
    ),
  };
}

async function rate(page) {
  await page.getByRole("button", { name: "Pas geç" }).click();
  await page.getByRole("button", { name: "Biliyordum" }).click();
  // Kayıt hemen yapılır, panel RATING_HOLD_MS ekranda kalıp söner; gitmesi beklenir.
  await page.getByRole("button", { name: "Biliyordum" }).waitFor({ state: "detached" });
  await waitSpinReady(page);
  await page.waitForTimeout(300);
}

async function shoot(page, name) {
  if (!SHOTS_DIR) return;
  await mkdir(SHOTS_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS_DIR, `${name}.png`) });
}

/**
 * stops: ayrı duyulan duruşların gövdesi; aynı anda duran makaralar bir kez çalar.
 * locks: yanıp normale dönen bant yarısı.
 */
async function checkTurns(page, label, { stops, locks, start, slide }) {
  const { light, medium, notification } = WEB_VIBRATION_MS;
  const stopPulses = [...(start ? [medium] : []), ...Array(stops.length).fill(light)];
  const cards = slide ? [QUESTION_ENTER_MS] : [];

  const review = await spin(page);
  await shoot(page, `${label}-tekrar`);
  check(`${label}, tekrar: bant cyan kalır`, review.settled.every((c) => c === ACCENT), review.settled.join());
  check(`${label}, tekrar: kartta kutusu yazar`, same(review.reviewText, [REVIEW_TEXT]), review.reviewText.join());
  check(`${label}, tekrar: ${stops.length} duruş ve iki zil`, same(review.stops, stops) && same(review.due, DUE_HZ), JSON.stringify(review));
  check(`${label}, tekrar: bildirim titreşimi en son`, same(review.pulses, [...stopPulses, notification]), JSON.stringify(review.pulses));
  check(`${label}: ${locks} bant geçişi`, same(review.locks.map((a) => a.ms), Array(locks).fill(BAND_LOCK_MS)), JSON.stringify(review.locks));
  check(`${label}: kart ${slide ? "kayarak" : "anında"} gelir`, same(review.cards.map((a) => a.ms), cards), JSON.stringify(review.cards));
  check(`${label}: duran satır ana yazı renginde`, review.winnerColors.every((c) => c === "rgb(230, 237, 243)"), review.winnerColors.join());

  await rate(page);
  check(`${label}: değerlendirince de cyan`, (await bandColors(page)).every((c) => c === ACCENT));

  const fresh = await spin(page);
  await shoot(page, `${label}-yeni`);
  check(`${label}, yeni soru: tekrar durumu çevirince temizlenir`, fresh.atStart.every((c) => c !== ACCENT), fresh.atStart.join());
  check(`${label}, yeni soru: bant normale döner`, fresh.settled.every((c) => c !== ACCENT), fresh.settled.join());
  check(`${label}, yeni soru: tekrar metni, sesi, titreşimi yok`, fresh.reviewText.length + fresh.due.length === 0 && same(fresh.pulses, stopPulses), JSON.stringify(fresh));
  check(`${label}, yeni soru: ${stops.length} duruş`, same(fresh.stops, stops), fresh.stops.join());
}

async function run(browser, url, title, options, expected) {
  console.log(title);
  const page = await openSeeded(browser, url, options);
  await checkTurns(page, title, expected);
  await page.context().close();
}

async function checkMuted(browser, url) {
  console.log("Ses ve titreşim kapalı");
  const page = await openSeeded(browser, url, { mode: "off", settings: { soundEnabled: false, hapticsEnabled: false } });
  const review = await spin(page);
  check("tekrarda bile ses ve titreşim yok", review.stops.length + review.due.length + review.pulses.length === 0, JSON.stringify(review));
  check("hiçbir ses node'u oluşmaz", (await page.evaluate(() => window.__audioNodes)) === 0);
  check("bant ve metin yine görünür", review.settled.every((c) => c === ACCENT) && same(review.reviewText, [REVIEW_TEXT]));
  await page.context().close();
}

/** Makaradaki soru filtreyle ekrandan kalkınca cyan başka bir soruyu işaret etmesin. */
async function checkFilter(browser, url) {
  console.log("Filtre değişimi");
  const page = await openSeeded(browser, url, { mode: "off" });
  await spin(page);
  await rate(page);
  await page.getByRole("button", { name: /kategori/ }).first().click();
  await page.getByRole("button", { name: /^Docker/ }).click();
  await page.waitForTimeout(400);
  check("soru makaradan kalkınca cyan da kalkar", (await bandColors(page)).every((c) => c !== ACCENT));
  await page.context().close();
}

/** Ses açılınca onay olarak konu makarasının duruş sesi çalar; kapatınca hiçbir şey. */
async function checkSoundConfirmation(browser, url) {
  console.log("Ses açma onayı");
  const page = await openSeeded(browser, url, { mode: "off", settings: { soundEnabled: false } });
  const speaker = page.getByRole("button", { name: "Makine sesi" });
  const takeNotes = () => page.evaluate(() => window.__log.notes.splice(0));
  await speaker.click();
  const opened = await takeNotes();
  check("açınca konu duruşu bir kez çalar", same(opened, [STOP_HZ[1]]), opened.join());
  await speaker.click();
  const closed = await takeNotes();
  check("kapatınca ses çalmaz", closed.length === 0, closed.join());
  await page.context().close();
}

async function main() {
  const server = await createServer({ logLevel: "error", clearScreen: false, server: { port: 5195 } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome" });
  } catch (error) {
    console.error("Google Chrome başlatılamadı; scan:review sistemdeki Chrome'u kullanır.");
    console.error(`  ${String(error?.message ?? error).split("\n")[0]}`);
    await server.close();
    process.exit(2);
  }

  const moving = { start: true, slide: true };
  const [category, topic] = STOP_HZ;
  const still = { start: false, slide: false, stops: [category], locks: 0 };
  try {
    await run(browser, url, "Tam", { mode: "full" }, { ...moving, stops: [category, topic], locks: 2 });
    await run(browser, url, "Kısa", { mode: "short" }, { ...moving, stops: [category, topic], locks: 2 });
    await run(browser, url, "Kapalı", { mode: "off" }, still);
    await run(browser, url, "Hareket azaltma", { reducedMotion: "reduce" }, still);
    // Açık seçim makarayı döndürür; CSS hareketleri sistem tercihine bağlı kalır.
    await run(browser, url, "Hareket azaltma + Tam", { mode: "full", reducedMotion: "reduce" }, { start: true, slide: false, stops: [category, topic], locks: 0 });
    await run(browser, url, "Tek kategori", { mode: "short", category: "docker" }, { ...moving, stops: [topic], locks: 1 });
    await checkMuted(browser, url);
    await checkSoundConfirmation(browser, url);
    await checkFilter(browser, url);
  } finally {
    await browser.close();
    await server.close();
  }

  console.log(failures > 0 ? `\n${failures} sorun.` : "\nDuruş ve tekrar her modda doğru.");
  process.exitCode = failures > 0 ? 1 : 0;
}

await main();
