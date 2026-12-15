import { REEL_TIMING, SHORT_SOUND_SCALE } from "./motion";
import type { AnimationMode } from "./progress";

/* ------------------------------------------------------------------ */
/* Dönüş planı — hangi modda hangi süre ve geri bildirim                */
/*                                                                     */
/* Değerler motion.ts'te; burası onları moda göre birleştirir.          */
/* Bileşenler kendi sabitlerini tutmaz. Saf: React ve DOM bilmez.       */
/* ------------------------------------------------------------------ */

export type ReelTiming = {
  durationMs: number;
  /** Görünen satırlarla hedef arasına konan dolgu satırı (components/drumStrip.ts). */
  fillRows: number;
};

export type SpinTiming = {
  /** Sol tambur önce durur. */
  left: ReelTiming;
  /** Sağ tambur ikinci durur ve turu açar. */
  right: ReelTiming;
  /** Ses zarflarının süre çarpanı (sounds.ts); 1 = tam. */
  soundScale: number;
};

/** Sol (kategori) ve sağ (konu) makaranın süreleri; sağ, kademe kadar sonra durur. */
function reelTimings(kind: keyof typeof REEL_TIMING): Pick<SpinTiming, "left" | "right"> {
  const { durationMs, staggerMs, categoryFillRows, topicFillRows } = REEL_TIMING[kind];
  return {
    left: { durationMs, fillRows: categoryFillRows },
    right: { durationMs: durationMs + staggerMs, fillRows: topicFillRows },
  };
}

/** Tam animasyon: makinenin asıl hissi. */
export const FULL_SPIN_TIMING: SpinTiming = {
  ...reelTimings("full"),
  soundScale: 1,
};

/**
 * Bir çekişin tam planı: süreler ve hangi geri bildirimlerin çalacağı.
 * Sonuç geri bildirimi (duruş sesi ve titreşimi) her modda var; burada
 * yalnızca isteğe bağlı olanlar.
 */
export type SpinPlan = SpinTiming & {
  /** false: tamburlar sonuca anında gelir (yalnızca oturma tıkı). */
  reelsAnimated: boolean;
  /** Başlangıç sesi ve titreşimi. */
  startFeedback: boolean;
  /** Dönüş sırasındaki satır tıkları. */
  ticks: boolean;
};

const FULL_PLAN: SpinPlan = {
  ...FULL_SPIN_TIMING,
  reelsAnimated: true,
  startFeedback: true,
  ticks: true,
};

const SHORT_PLAN: SpinPlan = {
  ...reelTimings("short"),
  soundScale: SHORT_SOUND_SCALE,
  reelsAnimated: true,
  startFeedback: true,
  ticks: true,
};

/** Kapalı: süre yok; yalnızca tek bir sonuç sesi ve titreşimi. */
const OFF_PLAN: SpinPlan = {
  left: { durationMs: 0, fillRows: 0 },
  right: { durationMs: 0, fillRows: 0 },
  soundScale: 1,
  reelsAnimated: false,
  startFeedback: false,
  ticks: false,
};

/**
 * Moda ve çekişin oturumdaki sırasına göre plan. spinIndex 1'den başlar:
 * oturumun (sayfa ya da uygulama açılışı) ilk çekişi 1. Kısa modda ilk
 * çekiş tam oynar: makinenin hissi bir kez görülsün, sonrakiler beklemesin.
 */
export function spinPlanFor(mode: AnimationMode, spinIndex: number): SpinPlan {
  if (mode === "off") return OFF_PLAN;
  if (mode === "short" && spinIndex > 1) return SHORT_PLAN;
  return FULL_PLAN;
}

/**
 * Etkin animasyon modu. Kullanıcının açık seçimi her zaman kazanır;
 * seçim yoksa sistemin hareket azaltma tercihi varsayılanı belirler:
 * açıksa Kapalı, değilse Kısa.
 */
export function resolveAnimationMode(
  chosen: AnimationMode | undefined,
  prefersReducedMotion: boolean,
): AnimationMode {
  if (chosen) return chosen;
  return prefersReducedMotion ? "off" : "short";
}
