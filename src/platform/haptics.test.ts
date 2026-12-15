import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* ------------------------------------------------------------------ */
/* Haptik — Capacitor ve eklenti taklit edilir                         */
/* ------------------------------------------------------------------ */

/*
  Platform bayrağı modül yüklenirken bir kez hesaplanıyor; her test
  Capacitor'ı kendi değeriyle taklit edip modülü yeniden yükler. Bu
  modülün durumu (ayar, son titreşim zamanı) da böylece sıfırlanır.
*/

const impact = vi.fn<(options: { style: string }) => Promise<void>>(() => Promise.resolve());
const notification = vi.fn<(options: { type: string }) => Promise<void>>(() => Promise.resolve());
const pluginFactory = vi.fn(() => ({
  Haptics: { impact, notification },
  NotificationType: { Success: "SUCCESS" },
  ImpactStyle: { Light: "LIGHT", Medium: "MEDIUM", Heavy: "HEAVY" },
}));
const vibrate = vi.fn<(pattern: number | number[]) => boolean>(() => true);

async function loadHaptics(native: boolean, { touch = true } = {}) {
  vi.resetModules();
  vi.stubGlobal("matchMedia", () => ({ matches: touch }));
  vi.doMock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => native, getPlatform: () => (native ? "android" : "web") },
  }));
  vi.doMock("@capacitor/haptics", pluginFactory);
  const { haptics } = await import("./haptics");
  return haptics;
}

/** Dinamik import ve eklenti çağrısının zinciri bitsin. */
async function flush(): Promise<void> {
  await vi.dynamicImportSettled();
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

beforeEach(() => {
  impact.mockReset().mockImplementation(() => Promise.resolve());
  notification.mockClear();
  pluginFactory.mockClear();
  vibrate.mockClear();
  vi.stubGlobal("navigator", { vibrate });
  vi.useFakeTimers();
});

afterEach(() => {
  vi.doUnmock("@capacitor/core");
  vi.doUnmock("@capacitor/haptics");
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("web", () => {
  it("olaylar navigator.vibrate darbelerine eşlenir, eklenti yüklenmez", async () => {
    const haptics = await loadHaptics(false);

    haptics.spinStart();
    vi.advanceTimersByTime(1000);
    haptics.reelStop();
    haptics.rated();
    haptics.notify();
    haptics.switchedOn();
    haptics.pullArmed();
    await flush();

    expect(vibrate.mock.calls.map(([pattern]) => pattern)).toEqual([15, 8, 8, [12, 60, 12], 15, 8]);
    expect(pluginFactory).not.toHaveBeenCalled();
  });

  it("ayar kapalıyken titreşmez; anahtar açılınca titreşir", async () => {
    const haptics = await loadHaptics(false);

    haptics.setEnabled(false);
    haptics.spinStart();
    haptics.reelStop();
    haptics.rated();
    haptics.notify();
    expect(vibrate).not.toHaveBeenCalled();

    haptics.switchedOn();
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(15);
  });

  it("dokunmatik olmayan cihazda hiçbir şey yapmaz", async () => {
    const haptics = await loadHaptics(false, { touch: false });

    haptics.spinStart();
    haptics.switchedOn();

    expect(vibrate).not.toHaveBeenCalled();
  });

  it("navigator.vibrate yoksa hiçbir şey yapmaz", async () => {
    vi.stubGlobal("navigator", {});
    const haptics = await loadHaptics(false);

    expect(() => haptics.spinStart()).not.toThrow();
  });

  it("navigator.vibrate fırlatırsa akış bozulmaz", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vibrate.mockImplementationOnce(() => {
      throw new Error("izin yok");
    });
    const haptics = await loadHaptics(false);

    expect(() => haptics.spinStart()).not.toThrow();
  });
});

describe("native", () => {
  it("olayları impact türlerine eşler, navigator.vibrate'i hiç çağırmaz", async () => {
    const haptics = await loadHaptics(true);

    haptics.spinStart();
    vi.advanceTimersByTime(1000);
    haptics.reelStop();
    vi.advanceTimersByTime(1000);
    haptics.rated();
    vi.advanceTimersByTime(1000);
    haptics.switchedOn();
    await flush();

    expect(impact.mock.calls.map(([options]) => options.style)).toEqual([
      "MEDIUM",
      "LIGHT",
      "LIGHT",
      "MEDIUM",
    ]);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("notify bildirim türünü kullanır", async () => {
    const haptics = await loadHaptics(true);

    haptics.notify();
    await flush();

    expect(notification).toHaveBeenCalledExactlyOnceWith({ type: "SUCCESS" });
    expect(impact).not.toHaveBeenCalled();
  });

  it("eklenti modül yüklenirken değil ilk olayda yüklenir", async () => {
    const haptics = await loadHaptics(true);
    await flush();
    expect(pluginFactory).not.toHaveBeenCalled();

    haptics.spinStart();
    await flush();
    expect(pluginFactory).toHaveBeenCalledTimes(1);
  });

  it("ayar kapalıyken eklentiyi çağırmaz", async () => {
    const haptics = await loadHaptics(true);

    haptics.setEnabled(false);
    haptics.spinStart();
    haptics.reelStop();
    haptics.rated();
    await flush();

    expect(impact).not.toHaveBeenCalled();
  });

  it("anahtar açılınca ayar henüz eşitlenmemiş olsa da titreşir", async () => {
    const haptics = await loadHaptics(true);

    haptics.setEnabled(false);
    haptics.switchedOn();
    await flush();

    expect(impact).toHaveBeenCalledExactlyOnceWith({ style: "MEDIUM" });
  });

  it("80 ms içinde gelen tambur duruşu düşer, sonrası titreşir", async () => {
    const haptics = await loadHaptics(true);

    // Hareket azaltma: başlangıç ve iki tambur aynı anda.
    haptics.spinStart();
    haptics.reelStop();
    haptics.reelStop();
    await flush();
    expect(impact).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(79);
    haptics.reelStop();
    vi.advanceTimersByTime(1);
    haptics.reelStop();
    await flush();
    expect(impact.mock.calls.map(([options]) => options.style)).toEqual(["MEDIUM", "LIGHT"]);
  });

  it("eklenti hatası fırlatmaz, geliştirmede console'a yazılır", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    impact.mockImplementation(() => Promise.reject(new Error("titreşim motoru yok")));
    const haptics = await loadHaptics(true);

    expect(() => haptics.spinStart()).not.toThrow();
    await flush();

    expect(warn).toHaveBeenCalledWith("[haptics]", expect.any(Error));
  });

  it("import hatası fırlatmaz, sonraki olay yeniden dener", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    pluginFactory.mockImplementationOnce(() => {
      throw new Error("chunk yüklenemedi");
    });
    const haptics = await loadHaptics(true);

    expect(() => haptics.spinStart()).not.toThrow();
    await flush();
    expect(impact).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    haptics.spinStart();
    await flush();
    expect(impact).toHaveBeenCalledExactlyOnceWith({ style: "MEDIUM" });
  });
});
