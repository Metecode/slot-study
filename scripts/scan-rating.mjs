/* ------------------------------------------------------------------ */
/* Değerlendirme taraması — seçim her durumda bir kez kaydediliyor mu   */
/*                                                                     */
/*   npm run scan:rating                                               */
/*                                                                     */
/* Seçimden hemen sonra (seçili düğmenin ekranda durduğu süre içinde)   */
/* çevirir, sayfayı yeniler ya da ikinci bir seçim yapar; sonra depodaki */
/* denemeleri okur. Beklenen hep aynı: tek deneme, ilk seçim.           */
/* Sorun varsa çıkış kodu 1.                                            */
/*                                                                     */
/* Tarayıcı indirmez: sistemdeki Google Chrome'u kullanır.              */
/* ------------------------------------------------------------------ */

import { chromium } from "playwright-core";
import { createServer } from "vite";

/** Seçili düğmenin ve "Kaydedildi"nin ekranda durduğu süre. */
const HOLD_MS = 400;
const ANSWER = "Deneme cevabı";
const CHOICES = [
  { label: "Biliyordum", key: "1", rating: 2 },
  { label: "Kısmen", key: "2", rating: 1 },
  { label: "Bilmiyordum", key: "3", rating: 0 },
];
const [KNEW, , DID_NOT] = CHOICES;

let failures = 0;

function check(label, ok, detail = "") {
  if (!ok) failures += 1;
  console.log(`  ${ok ? "✓" : "✗"} ${label}${ok || detail === "" ? "" : `  (${detail})`}`);
}

const spinControl = (page) => page.getByRole("button", { name: "Kolu çek" });
const answerBox = (page) => page.getByRole("textbox", { name: "Cevabın" });
const choiceButton = (page, choice) => page.getByRole("button", { name: choice.label, exact: false });
const savedLine = (page) => page.locator('section:has(button[aria-keyshortcuts]) p[aria-live]');

async function spin(page) {
  await spinControl(page).focus();
  await page.keyboard.press("Enter");
}

/** Sayfada çalışır: ilerlemesi boş, modu seçilmiş bir kayıt yazar. */
async function seedStore(mode) {
  const { QUESTIONS } = await import("/src/content/index.ts");
  const { indexedDbAdapter } = await import("/src/platform/storage/indexedDbAdapter.ts");
  const { emptyStore } = await import("/src/domain/progress.ts");
  const { STORE_KEY, STORE_NS } = await import("/src/storage/storeKeys.ts");
  const store = emptyStore();
  const categories = [...new Set(QUESTIONS.map((q) => q.category))];
  Object.assign(store.settings, {
    activeCategories: categories,
    knownCategories: categories,
    initialized: true,
    soundEnabled: false,
    animationMode: mode,
  });
  await indexedDbAdapter.set(STORE_NS, STORE_KEY, store);
}

/** Sayfada çalışır: diske yazılmış bütün denemeler. */
async function readAttempts() {
  const { indexedDbAdapter } = await import("/src/platform/storage/indexedDbAdapter.ts");
  const { STORE_KEY, STORE_NS } = await import("/src/storage/storeKeys.ts");
  const store = await indexedDbAdapter.get(STORE_NS, STORE_KEY);
  return Object.values(store.progress).flatMap((record) => record.attempts);
}

async function checkSaved(page, label, rating) {
  const attempts = await page.evaluate(readAttempts);
  const ok = attempts.length === 1 && attempts[0].selfRating === rating && attempts[0].answer === ANSWER;
  check(`${label}: tek deneme, ilk seçim`, ok, `kayıt: ${JSON.stringify(attempts.map((a) => a.selfRating))}`);
}

/** Taze bir oturumda bir soruyu cevaplar; sayfa sonuç ekranında döner. */
async function openResult(browser, url, { mode = "off", reducedMotion = "no-preference" } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 1600 },
    reducedMotion,
    serviceWorkers: "block",
  });
  // Arka uç yok: oturum yenileme 401 alır, uygulama misafir modunda açılır.
  await context.route("**/api/**", (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"error":"unauthorized"}' }),
  );
  const page = await context.newPage();
  page.on("pageerror", (error) => check(`sayfa hatası: ${error.message}`, false));
  await page.goto(url);
  await spinControl(page).waitFor();
  await page.evaluate(seedStore, mode);
  await page.reload();
  await spinControl(page).waitFor();
  await spin(page);
  await answerBox(page).fill(ANSWER);
  await page.getByRole("button", { name: "Gönder" }).click();
  await choiceButton(page, KNEW).waitFor();
  // Kart girişleri bitsin: düğmeler yerinde dursun.
  await page.waitForTimeout(900);
  return page;
}

async function withResult(browser, url, options, scenario) {
  const page = await openResult(browser, url, options);
  await scenario(page);
  await page.context().close();
}

/** Seçer, bekleme süresi dolmadan çevirir, yeni soru gelince depoya bakar. */
async function chooseThenSpin(page, label, choice, choose) {
  await choose(page, choice);
  const chosenAt = Date.now();
  await spin(page);
  const elapsed = Date.now() - chosenAt;
  check(`${label}: çevirme bekleme süresinin içinde`, elapsed < HOLD_MS, `${elapsed} ms`);
  await answerBox(page).waitFor({ timeout: 6000 });
  await page.waitForTimeout(300);
  await checkSaved(page, label, choice.rating);
}

const byClick = (page, choice) => choiceButton(page, choice).click();
const byKey = (page, choice) => page.keyboard.press(choice.key);

async function checkSpinAfterChoice(browser, url) {
  console.log("Seçimden hemen sonra çevirme");
  for (const choice of CHOICES) {
    await withResult(browser, url, {}, (page) => chooseThenSpin(page, `${choice.label}, tıklama`, choice, byClick));
    await withResult(browser, url, {}, (page) => chooseThenSpin(page, `${choice.label}, tuş ${choice.key}`, choice, byKey));
  }
  await withResult(browser, url, { mode: "short" }, (page) => chooseThenSpin(page, "Kısa mod", KNEW, byClick));
  await withResult(browser, url, { mode: "full" }, (page) => chooseThenSpin(page, "Tam mod", KNEW, byClick));
  await withResult(browser, url, { reducedMotion: "reduce" }, (page) => chooseThenSpin(page, "Hareket azaltma", KNEW, byClick));
}

async function checkReload(browser, url) {
  console.log("Seçimden hemen sonra sayfa yenileme");
  await withResult(browser, url, {}, async (page) => {
    await byClick(page, KNEW);
    await page.reload();
    await spinControl(page).waitFor();
    await checkSaved(page, "Yenileme", KNEW.rating);
  });
}

async function checkFirstChoiceWins(browser, url) {
  console.log("İlk seçim kesin");
  const { label: first } = KNEW;
  const second = {
    tıklama: async (page) => {
      // Düğme disabled olduğu için locator.click beklerdi; gerçek fare tıklaması.
      const box = await choiceButton(page, DID_NOT).boundingBox();
      await byClick(page, KNEW);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    },
    tuş: async (page) => {
      await byClick(page, KNEW);
      await byKey(page, DID_NOT);
    },
    "aynı anda": (page) =>
      page.evaluate(
        (labels) => {
          const buttons = labels.map((label) =>
            [...document.querySelectorAll("button[aria-keyshortcuts]")].find((b) => b.textContent.startsWith(label)),
          );
          for (const button of buttons) button.click();
        },
        [KNEW.label, DID_NOT.label],
      ),
    "çift tıklama": (page) => choiceButton(page, KNEW).dblclick(),
  };
  for (const [how, choose] of Object.entries(second)) {
    const label = how === "çift tıklama" ? `${first}, ${how}` : `${first}, hemen sonra ${DID_NOT.label} (${how})`;
    await withResult(browser, url, {}, async (page) => {
      await choose(page);
      const chosen = await page.locator('[data-chosen="true"]').allTextContents();
      check(`${label}: ekranda ilk seçim işaretli`, chosen.length === 1 && chosen[0].startsWith(first), chosen.join());
      await page.waitForTimeout(HOLD_MS + 600);
      await checkSaved(page, label, KNEW.rating);
    });
  }
}

/** Kayıt anında, gösterim sonra: seçim okunacak kadar durur, çevirince ya da hareket azaltmada durmaz. */
async function checkHold(browser, url) {
  console.log("Kayıttan sonraki gösterim");
  await withResult(browser, url, {}, async (page) => {
    await byClick(page, KNEW);
    await page.waitForTimeout(150);
    await checkSaved(page, "Panel ekrandayken", KNEW.rating);
    check("sonuç satırı görünür ve ekran okuyucuya açık", / tekrar$/.test(await savedLine(page).textContent()) && (await page.locator("[inert] [data-chosen]").count()) === 0);
    await page.waitForTimeout(HOLD_MS + 500);
    check("sonra panel kalkar", (await choiceButton(page, KNEW).count()) === 0);
  });
  await withResult(browser, url, { mode: "full" }, async (page) => {
    await byClick(page, KNEW);
    await spin(page);
    // Kolun inişi 165 ms; dönüş başlayınca panel söner, beklemeyi doldurmaz.
    await page.waitForFunction(() => document.querySelector("[inert] [data-chosen]"), null, { timeout: 350 }).then(
      () => check("çevirince panel beklemeden söner", true),
      () => check("çevirince panel beklemeden söner", false),
    );
  });
  await withResult(browser, url, { reducedMotion: "reduce" }, async (page) => {
    await byClick(page, KNEW);
    await page.waitForTimeout(50);
    check("hareket azaltmada panel hemen kalkar", (await choiceButton(page, KNEW).count()) === 0);
  });
}

async function main() {
  const server = await createServer({ logLevel: "error", clearScreen: false, server: { port: 5194 } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome" });
  } catch (error) {
    console.error("Google Chrome başlatılamadı; scan:rating sistemdeki Chrome'u kullanır.");
    console.error(`  ${String(error?.message ?? error).split("\n")[0]}`);
    await server.close();
    process.exit(2);
  }

  try {
    await checkSpinAfterChoice(browser, url);
    await checkReload(browser, url);
    await checkFirstChoiceWins(browser, url);
    await checkHold(browser, url);
  } finally {
    await browser.close();
    await server.close();
  }

  console.log(failures > 0 ? `\n${failures} sorun.` : "\nHer seçim bir kez ve anında kaydedildi.");
  process.exitCode = failures > 0 ? 1 : 0;
}

await main();
