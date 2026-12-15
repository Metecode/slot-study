import { RESULT_FEEDBACK_GAP_MS, WEB_VIBRATION_MS } from "../domain/motion";
import { platformFeatures } from "./index";

/* ------------------------------------------------------------------ */
/* Haptik geri bildirim — uygulamanın tek titreşim kapısı              */
/* ------------------------------------------------------------------ */

/*
  Uygulama kodu eklentiyi ya da navigator.vibrate'i doğrudan çağırmaz;
  olayın adını söyler (spinStart, reelStop...), hangi darbenin verileceğine
  burası, darbenin nasıl üretileceğine adapter karar verir:

  - Native: @capacitor/haptics. İlk darbede dinamik import ile yüklenir;
    web bundle'ına ve precache'e girmez (bkz. vite.config.ts).
  - Web: navigator.vibrate, yalnızca dokunmatik cihazda ve varsa
    (platformFeatures.haptics). Süreler domain/motion.ts'te.
  - Öbür durumlarda hiçbir şey: iOS Safari'de vibrate yok, masaüstünde
    motor yok.

  Haptik asla akışı bozmaz: çağıran hiçbir şey beklemez, hata yutulur,
  yalnızca geliştirmede console'a yazılır.
*/

/** notification: sonuca dikkat çeken iki darbelik örüntü. */
export type HapticPulse = "light" | "medium" | "notification";

type HapticsAdapter = { play: (pulse: HapticPulse) => void };

function report(error: unknown): void {
  if (import.meta.env.DEV) console.warn("[haptics]", error);
}

type HapticsModule = typeof import("@capacitor/haptics");
let pluginPromise: Promise<HapticsModule> | null = null;

function loadPlugin(): Promise<HapticsModule> {
  // Yükleme başarısızsa önbelleğe alınmaz, bir sonraki çağrı yeniden dener.
  pluginPromise ??= import("@capacitor/haptics").catch((error: unknown) => {
    pluginPromise = null;
    throw error;
  });
  return pluginPromise;
}

const nativeHaptics: HapticsAdapter = {
  play(pulse) {
    loadPlugin()
      .then(({ Haptics, ImpactStyle, NotificationType }) =>
        pulse === "notification"
          ? Haptics.notification({ type: NotificationType.Success })
          : Haptics.impact({ style: pulse === "light" ? ImpactStyle.Light : ImpactStyle.Medium }),
      )
      .catch(report);
  },
};

const webHaptics: HapticsAdapter = {
  play(pulse) {
    try {
      navigator.vibrate(WEB_VIBRATION_MS[pulse]);
    } catch (error) {
      // Bazı tarayıcılar izinsiz bağlamda (ör. iframe) fırlatabilir.
      report(error);
    }
  },
};

const noHaptics: HapticsAdapter = { play() {} };

function selectAdapter(): HapticsAdapter {
  if (platformFeatures.hapticsPlugin) return nativeHaptics;
  return platformFeatures.haptics ? webHaptics : noHaptics;
}

const adapter = selectAdapter();

let enabled = true;
let lastPulseAt = Number.NEGATIVE_INFINITY;

/** Ayara bakmadan titreşir; ayar kontrolü çağıranda. */
function play(pulse: HapticPulse): void {
  lastPulseAt = Date.now();
  adapter.play(pulse);
}

export const haptics = {
  /** Dönüş başladı; başlangıç sesiyle aynı anda çağrılır. */
  spinStart(): void {
    if (enabled) play("medium");
  },

  /** Aşağı çekmede eşik geçildi: bırakılırsa çevirir. */
  pullArmed(): void {
    if (enabled) play("light");
  },

  /** Dönen bir tambur durdu; duruş sesiyle aynı anda çağrılır. */
  reelStop(): void {
    if (!enabled) return;
    // İki tambur aynı karede durunca darbeler üst üste binip tek bir vızıltıya dönüşüyordu.
    if (Date.now() - lastPulseAt < RESULT_FEEDBACK_GAP_MS) return;
    play("light");
  },

  /** Öz-değerlendirme seçildi; üç seçenekte aynı, kaydın alındığını söyler. */
  rated(): void {
    if (enabled) play("light");
  },

  /** Sonuca dikkat çeken bildirim. */
  notify(): void {
    if (enabled) play("notification");
  },

  /**
   * Titreşim anahtarı açıldı: kullanıcı çalıştığını hemen hissetsin (ses
   * açılınca başlangıç sesinin çalması gibi). Ayar henüz eşitlenmemiş
   * olabilir, bu yüzden ona bakmaz.
   */
  switchedOn(): void {
    play("medium");
  },

  /** Kullanıcının tercihi; App her değişimde eşitler. */
  setEnabled(value: boolean): void {
    enabled = value;
  },
};
