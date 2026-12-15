/* ------------------------------------------------------------------ */
/* Hareket ve geri bildirim sabitleri — tek kaynak                      */
/*                                                                     */
/* Yalnızca değerler: süre, mesafe, oran, eşik. Hangi modda hangisinin  */
/* geçerli olduğu spinTiming.ts'te. Bileşenler kendi sayısını tutmaz.   */
/* ------------------------------------------------------------------ */

/**
 * Makaraların süreleri. Kategori önce durur, konu staggerMs sonra: gerilim
 * bu aradan doğar. Konu aynı zamanda daha çok satır geçer; hız iki makarada
 * yakın kalır, fark yalnızca ne zaman durduklarında.
 */
export const REEL_TIMING = {
  full: { durationMs: 1600, staggerMs: 600, categoryFillRows: 20, topicFillRows: 27 },
  short: { durationMs: 340, staggerMs: 220, categoryFillRows: 4, topicFillRows: 7 },
} as const;

/** Makaranın biçimi: hedefi ne kadar aşacağı ve aşmaya ayrılan süre payı. */
export const REEL_OVERSHOOT_ROWS = 0.38;
export const REEL_TRAVEL_SHARE = 0.84;

/**
 * Hareket bulanıklığı: dikey stdDeviation, bir referans karede geçilen
 * yolun REEL_BLUR_PER_FRAME katı, en fazla REEL_BLUR_MAX_PX. Referans kare
 * sabit (60 Hz): 120 Hz ekranda aynı hız aynı bulanıklığı versin.
 */
export const REEL_BLUR_MAX_PX = 9;
export const REEL_BLUR_PER_FRAME = 0.2;
export const REEL_BLUR_FRAME_MS = 1000 / 60;

/**
 * Makarayı aşağı çekme. Şerit parmağın yolunu dirençle izler; eşikte
 * bırakınca döner, öncesinde PULL_RETURN_MS'de yerine gelir. Üst sınırda
 * şerit bir satırdan az kayar (160 × 0.32 = 51 px, en küçük satır 56 px):
 * üstte görünecek tek yedek satır yeter (components/drumStrip.ts).
 */
export const PULL_THRESHOLD_PX = 70;
export const PULL_RESISTANCE = 0.32;
export const PULL_MAX_PX = 160;
export const PULL_RETURN_MS = 260;

/** Makara durunca bandın kenarlığı accent'ten normale bu sürede döner. */
export const BAND_LOCK_MS = 450;

/** Soru kartının girişi: süre ve aşağıdan gelme mesafesi. */
export const QUESTION_ENTER_MS = 250;
export const QUESTION_ENTER_OFFSET_PX = 8;

/** Kısa modda ses sürelerinin çarpanı. */
export const SHORT_SOUND_SCALE = 0.6;

/**
 * İki satır tıkı arasındaki en kısa süre. Daha sık tıklar ayrı ayrı
 * duyulmuyor, tek bir vızıltıya dönüşüyor. Sınır iki makara için ortak.
 */
export const TICK_MIN_GAP_MS = 38;

/**
 * Bir sonuç geri bildirimi (duruş sesi ya da titreşimi) öncekinden bu
 * kadar kısa süre sonra gelirse düşer. İki tambur aynı anda durduğunda
 * (Kapalı mod, atlama) iki darbe üst üste binip tek bir vızıltıya
 * dönüşüyordu.
 */
export const RESULT_FEEDBACK_GAP_MS = 80;

/**
 * Tekrar sesi ve titreşimi son duruştan bu kadar sonra gelir. Aynı anda
 * gelse native'de duruş darbesi bildirim darbesine karışırdı.
 * RESULT_FEEDBACK_GAP_MS'ten uzun kalmalı.
 */
export const DUE_FEEDBACK_DELAY_MS = 120;

/** Tekrar sesi: iki kısa nota. */
export const DUE_SOUND = { notesHz: [1319, 1760], gapMs: 130, decayMs: 400, peak: 0.2 } as const;

/** Web'de titreşim darbeleri (navigator.vibrate): süre ya da [darbe, ara, darbe]. */
export const WEB_VIBRATION_MS: Record<"light" | "medium" | "notification", number | number[]> = {
  light: 8,
  medium: 15,
  notification: [12, 60, 12],
};
