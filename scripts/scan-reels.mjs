/* ------------------------------------------------------------------ */
/* Makara taraması — boyut değişince makara yerinde mi                  */
/*                                                                     */
/*   npm run scan:reels                                                */
/*                                                                     */
/* Gerçek tarayıcıda viewport değiştirilir (1280 → 360 → 1280, dönüş    */
/* sırasında da) ve her adımda iki tamburun ödeme çizgisindeki satırı   */
/* ölçülür: kazanan (.mid) satır çizginin üstünde ve pencere dolu mu.   */
/* Ardından her animasyon modunda dönüş kare kare izlenir: ilk kare     */
/* ekrandakiyle aynı mı, makaralar sırayla mı duruyor, bulanıklık       */
/* duruşta kalkıyor mu, kola art arda basmak dönüşü bozuyor mu.         */
/* jsdom yerleşim hesaplamadığı için Vitest'te yapılamıyor; öteleme     */
/* hesabının birim testi src/components/drumStrip.test.ts.              */
/* Sorun varsa çıkış kodu 1.                                            */
/*                                                                     */
/* Tarayıcı indirmez: sistemdeki Google Chrome'u kullanır.              */
/* ------------------------------------------------------------------ */

import { chromium } from "playwright-core";
import { createServer } from "vite";

import { REEL_TIMING } from "../src/domain/motion.ts";

const WIDE = { width: 1280, height: 800 };
const NARROW = { width: 360, height: 780 };

/** Ölçülen duruş, beklenenden en fazla bu kadar geç olabilir (birkaç kare). */
const STOP_TOLERANCE_MS = 80;

/** Modun beklenen duruşları: [kategori, konu] ms. */
function expectedStops({ durationMs, staggerMs }) {
  return [durationMs, durationMs + staggerMs];
}

/*
  Sayfada çalışır. Her tambur için: ödeme çizgisinin dikey ortasına en
  yakın satır, kazanan satır ve pencerede görünen dolu satır sayısı.
  Makine dar ekranda rotateX ile eğik; ölçüler izdüşüm, tolerans buna göre.
*/
function measureReels() {
  const bay = document.querySelector("[data-rows]");
  const payline = bay.querySelector(':scope > [class*="payline"]');
  const line = payline.getBoundingClientRect();
  const lineCenter = (line.top + line.bottom) / 2;

  return [...bay.querySelectorAll('[class*="window"]')].map((win) => {
    const box = win.getBoundingClientRect();
    const faces = [...win.querySelectorAll('[class*="face"]')];
    const rects = faces.map((face) => face.getBoundingClientRect());
    const visible = rects.filter((r) => r.bottom > box.top + 1 && r.top < box.bottom - 1);
    const filled = faces.filter((face, i) => visible.includes(rects[i]) && face.textContent.trim() !== "");

    let nearest = 0;
    rects.forEach((r, i) => {
      const d = Math.abs((r.top + r.bottom) / 2 - lineCenter);
      if (d < Math.abs((rects[nearest].top + rects[nearest].bottom) / 2 - lineCenter)) nearest = i;
    });
    // Şeridin başında önceki duruşun orta satırı da .mid; kazanan sonuncusu.
    const winner = faces.findLastIndex((face) => face.className.includes("mid"));
    const offset = Math.abs((rects[nearest].top + rects[nearest].bottom) / 2 - lineCenter);

    return {
      frozen: win.dataset.frozen === "true",
      onLine: faces[nearest].textContent,
      winner: faces[winner]?.textContent ?? null,
      atLine: nearest === winner && offset < rects[nearest].height / 4,
      filled: filled.length,
      expected: win.dataset.frozen === "true" ? 1 : 3,
    };
  });
}

/*
  Tamburların durmasını bekler. Makara requestAnimationFrame ile döndüğü
  için getAnimations() onu görmez: şerit ötelemesi 5 kare üst üste aynı
  kalmalı. Kolun inişi sırasında şerit henüz durur; pull() dönüşün
  başlamasını kendisi bekler.
*/
async function waitSettled(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const read = () => [...document.querySelectorAll('[class*="strip"]')].map((s) => s.style.transform).join();
        let last = read();
        let same = 0;
        const step = () => {
          const now = read();
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 5) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
  );
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
  // Ödeme çizgisinin opaklık geçişi; ölçümü etkilemiyor ama ekran görüntüsü için.
  await page.waitForTimeout(300);
}

let failures = 0;

async function check(page, label) {
  const reels = await page.evaluate(measureReels);
  const problems = reels.flatMap((reel, i) => {
    const side = i === 0 ? "sol" : "sağ";
    const out = [];
    if (!reel.atLine) out.push(`${side}: çizgide "${reel.onLine}", kazanan "${reel.winner}"`);
    if (reel.filled !== reel.expected) out.push(`${side}: ${reel.filled}/${reel.expected} satır dolu`);
    return out;
  });
  if (problems.length > 0) {
    failures += 1;
    console.log(`  ✗ ${label}`);
    for (const problem of problems) console.log(`      ${problem}`);
  } else {
    console.log(`  ✓ ${label}  (${reels.map((r) => r.winner).join(" / ")})`);
  }
}

async function pull(page) {
  const lever = page.getByRole("button", { name: "Kolu çek" });
  await page.waitForFunction(() => !document.querySelector('button[aria-label="Kolu çek"]')?.disabled);
  await lever.focus();
  await page.keyboard.press("Enter");
}

/* ------------------------------------------------------------------ */
/* Dönüş izleme                                                        */
/* ------------------------------------------------------------------ */

/** Sayfada çalışır: her karede iki şeridin görünen satırlarını ve filtresini kaydeder. */
function startTrace() {
  const trace = [];
  window.__reelTrace = trace;
  const step = (now) => {
    if (window.__reelTrace !== trace) return;
    trace.push({
      now,
      reels: [...document.querySelectorAll('[data-rows] [class*="strip"]')].map((strip) => {
        const faces = [...strip.children];
        const shift = Number(/-?[\d.]+(?=%)/.exec(strip.style.transform)?.[0] ?? 0);
        const rows = (-shift / 100) * faces.length;
        const top = Math.round(rows);
        return {
          rows,
          end: faces.length - 3,
          visible: faces.slice(top, top + 3).map((face) => face.textContent).join(" | "),
          blurred: strip.parentElement.style.filter !== "",
        };
      }),
    });
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const answerBox = (page) => page.getByRole("textbox", { name: "Cevabın" });

/** Bir dönüşü izler; presses > 1 ise kola art arda basılır. Sorunları döndürür. */
async function traceSpin(page, { timing, presses }) {
  const animated = timing !== null;
  const before = await page.evaluate(() =>
    [...document.querySelectorAll('[data-rows] [class*="strip"]')].map((strip) => {
      const faces = [...strip.children].slice(-3);
      return faces.map((face) => face.textContent).join(" | ");
    }),
  );
  await page.evaluate(startTrace);
  await pull(page);
  for (let i = 1; i < presses; i += 1) {
    await page.keyboard.press(i % 2 ? "Enter" : "Space");
    await page.waitForTimeout(15);
  }
  await answerBox(page).waitFor({ timeout: 6000 });
  await waitSettled(page);
  const trace = await page.evaluate(() => {
    const done = window.__reelTrace;
    window.__reelTrace = null;
    return done;
  });

  const problems = [];
  const stops = [0, 1].map((i) => {
    const side = i === 0 ? "sol" : "sağ";
    const frames = trace.map((t) => ({ now: t.now, ...t.reels[i] }));
    const startAt = frames.findIndex((f) => f.rows < f.end - 0.5);
    if (frames.at(-1).blurred) problems.push(`${side}: duruşta filtre kaldı`);
    if (!animated) {
      if (startAt >= 0) problems.push(`${side}: Kapalı modda makara oynadı`);
      return 0;
    }
    if (startAt < 0) {
      problems.push(`${side}: makara dönmedi`);
      return 0;
    }
    const spin = frames.slice(startAt);
    if (spin[0].rows > 0.01 || spin[0].visible !== before[i]) {
      problems.push(`${side}: ilk kare "${spin[0].visible}" (${spin[0].rows.toFixed(2)}), önce "${before[i]}"`);
    }
    // Geri oturma 0.38 satır; daha büyük bir geri gidiş yeniden başlamış demektir.
    if (spin.some((f, k) => k > 0 && f.rows < spin[k - 1].rows - 0.5)) problems.push(`${side}: dönüş ortasında başa sardı`);
    // Yüzde yuvarlanarak okunuyor; 0.001 satır duruş sayılır.
    const stopAt = spin.findLastIndex((f) => Math.abs(f.rows - f.end) > 1e-3) + 1;
    if (stopAt >= spin.length) {
      problems.push(`${side}: hedefte durmadı`);
      return 0;
    }
    return Math.round(spin[stopAt].now - spin[0].now);
  });
  if (timing) {
    const expected = expectedStops(timing);
    // Duruş bir sonraki karede görülür; erken durmanın payı bir kare.
    if (stops.some((ms, i) => ms < expected[i] - 17 || ms > expected[i] + STOP_TOLERANCE_MS)) {
      problems.push(`duruş ${stops.join(" / ")} ms, beklenen ${expected.join(" / ")} ms`);
    }
  }
  return { problems, stops };
}

/** Turu kapatır; kol yeniden çekilebilir olur. */
async function closeTurn(page) {
  await page.getByRole("button", { name: "Pas geç" }).click();
  await page.getByRole("button", { name: "Biliyordum" }).click();
  await waitSettled(page);
}

/** timing: motion.ts'teki mod süreleri; makaranın oynamaması gerekiyorsa null. */
async function checkMode(page, label, timing) {
  for (const presses of [1, 1, 8]) {
    const { problems, stops } = await traceSpin(page, { timing, presses });
    const name = `${label}${presses > 1 ? `, ${presses} hızlı basma` : ""}`;
    if (problems.length > 0) {
      failures += 1;
      console.log(`  ✗ ${name}`);
      for (const problem of problems) console.log(`      ${problem}`);
    }
    await check(page, `${name}: ${stops.join(" / ")} ms`);
    await closeTurn(page);
  }
}

async function main() {
  const server = await createServer({ logLevel: "error", clearScreen: false, server: { port: 5197 } });
  await server.listen();
  const url = server.resolvedUrls.local[0];

  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome" });
  } catch (error) {
    console.error("Google Chrome başlatılamadı; scan:reels sistemdeki Chrome'u kullanır.");
    console.error(`  ${String(error?.message ?? error).split("\n")[0]}`);
    await server.close();
    process.exit(2);
  }

  try {
    const context = await browser.newContext({ viewport: WIDE, serviceWorkers: "block" });
    // Arka uç yok: oturum yenileme 401 alır, uygulama misafir modunda açılır.
    await context.route("**/api/**", (route) =>
      route.fulfill({ status: 401, contentType: "application/json", body: '{"error":"unauthorized"}' }),
    );
    const page = await context.newPage();
    await page.goto(url);
    await page.getByRole("button", { name: "Kolu çek" }).waitFor();
    await waitSettled(page);

    console.log("Duruşta boyut değişimi");
    await check(page, "1280 açılış");
    await page.setViewportSize(NARROW);
    await waitSettled(page);
    await check(page, "1280 → 360");
    await page.setViewportSize(WIDE);
    await waitSettled(page);
    await check(page, "360 → 1280");

    console.log("Dönüş sırasında boyut değişimi");
    for (const [from, to, label] of [
      [WIDE, NARROW, "1280'de çek, dönerken 360"],
      [NARROW, WIDE, "360'ta çek, dönerken 1280"],
    ]) {
      await page.setViewportSize(from);
      await pull(page);
      // İlk çekiş tam: 1600 / 2200 ms (domain/motion.ts); ortasında değiştir.
      await page.waitForTimeout(500);
      await page.setViewportSize(to);
      await waitSettled(page);
      await check(page, label);
      // Değerlendirme ekranından makineye dön: bir sonraki çekiş için.
      await page.goto(url);
      await page.getByRole("button", { name: "Kolu çek" }).waitFor();
      await waitSettled(page);
    }

    console.log("Animasyon modları (kategori / konu duruşu)");
    await page.setViewportSize(WIDE);
    await page.getByRole("button", { name: "Ayarlar" }).first().click();
    for (const [mode, timing] of [["Tam", REEL_TIMING.full], ["Kısa", REEL_TIMING.short], ["Kapalı", null]]) {
      await page.getByRole("radio", { name: mode }).click();
      await checkMode(page, mode, timing);
    }
    await context.close();

    // Seçim yapılmamışken sistem tercihi Kapalı'ya düşürür.
    const reduced = await browser.newContext({ viewport: NARROW, serviceWorkers: "block", reducedMotion: "reduce" });
    await reduced.route("**/api/**", (route) => route.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
    const reducedPage = await reduced.newPage();
    await reducedPage.goto(url);
    await reducedPage.getByRole("button", { name: "Kolu çek" }).waitFor();
    await checkMode(reducedPage, "Hareket azaltma", null);
    await reduced.close();
  } finally {
    await browser.close();
    await server.close();
  }

  console.log(failures > 0 ? `\n${failures} adımda sorun.` : "\nMakaralar her adımda yerinde.");
  process.exitCode = failures > 0 ? 1 : 0;
}

await main();
