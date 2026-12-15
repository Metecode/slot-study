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

/**
 * Değerlendirmeden sonra panelin ekranda kaldığı süre: kullanıcı neye
 * bastığını ve "Kaydedildi" satırını okusun. Kayıt bunu beklemez.
 */
export const RATING_HOLD_MS = 400;

/** Sahneden çıkan ekranın sönmesi; tokens.css'teki --dur-base ile aynı olmalı. */
export const STAGE_EXIT_MS = 240;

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

/** Web'de titreşim darbeleri (navigator.vibrate): süre ya da [darbe, ara, darbe]. */
export const WEB_VIBRATION_MS: Record<"light" | "medium" | "notification", number | number[]> = {
  light: 8,
  medium: 15,
  notification: [12, 60, 12],
};

/* ------------------------------------------------------------------ */
/* Ses seti (Mekanik) — sentez audio/sounds.ts'te                       */
/* ------------------------------------------------------------------ */

/** Filtrelenmiş beyaz gürültü; frekans her çalımda minHz–maxHz arasından rastgele. */
export type NoiseSpec = {
  filter: "bandpass" | "lowpass";
  minHz: number;
  maxHz: number;
  q: number;
  gain: number;
  durationMs: number;
};

/** Sinüs; toHz varsa süresi içinde oraya üstel kayar. */
export type ToneSpec = {
  hz: number;
  toHz?: number;
  gain: number;
  durationMs: number;
  delayMs?: number;
};

/** Üstel sönümün indiği seviye; duyulmaz ama sıfır değil. */
export const SOUND_SILENCE = 0.0001;

/** Kaynak, zarfı bittikten bu kadar sonra durdurulur. */
export const SOUND_TAIL_MS = 20;

/** Bir kez üretilen beyaz gürültünün uzunluğu; en uzun gürültü sesinin on katı. */
export const NOISE_BUFFER_MS = 500;

/** Satır tıkı. */
export const TICK_SOUND: NoiseSpec = { filter: "bandpass", minHz: 2400, maxHz: 3400, q: 6, gain: 0.9, durationMs: 16 };

/** Dönüş başlangıcı: kısa bir bırakma sesi. */
export const SPIN_SOUND: NoiseSpec = { filter: "bandpass", minHz: 1600, maxHz: 1600, q: 1, gain: 0.35, durationMs: 40 };

type StopSpec = { contact: NoiseSpec; body: ToneSpec };

function stopSpec({ contactHz, bodyHz }: { contactHz: number; bodyHz: number }): StopSpec {
  return {
    contact: { filter: "lowpass", minHz: contactHz, maxHz: contactHz, q: 1, gain: 0.55, durationMs: 50 },
    body: { hz: bodyHz, toHz: 55, gain: 0.35, durationMs: 130 },
  };
}

/** Duruş, sırayla kategori ve konu makarası: boğuk temas ve düşen gövde. */
export const STOP_SOUND: readonly [StopSpec, StopSpec] = [
  stopSpec({ contactHz: 850, bodyHz: 115 }),
  stopSpec({ contactHz: 1200, bodyHz: 150 }),
];

/** Üst ses temelin dörtte biri seviyesinde ve %35'i uzunluğunda: 0.07 → 0.0175, 800 → 280 ms. */
function bellSpec({ hz, delayMs, durationMs }: { hz: number; delayMs: number; durationMs: number }): ToneSpec[] {
  return [
    { hz, gain: 0.07, durationMs, delayMs },
    { hz: hz * 2.76, gain: 0.0175, durationMs: durationMs * 0.35, delayMs },
  ];
}

/** Tekrar sesi: iki küçük zil, her biri temel ses ve daha kısa üst sesi (f × 2.76). */
export const DUE_SOUND: readonly ToneSpec[] = [
  ...bellSpec({ hz: 1319, delayMs: 0, durationMs: 800 }),
  ...bellSpec({ hz: 1760, delayMs: 130, durationMs: 900 }),
];
