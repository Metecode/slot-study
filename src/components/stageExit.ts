import type { Phase } from "../domain/session";

/* ------------------------------------------------------------------ */
/* Sahneden çıkan ekranın adımları                                     */
/* ------------------------------------------------------------------ */

/** hold: olduğu gibi durur, erişilebilir. fade: söner ve etkisizdir (inert). */
export type ExitStep = "hold" | "fade";

/** fade, Stage.module.css'teki çıkış süresiyle (--dur-base) aynı olmalı. */
export const EXIT_STEP_MS: Record<ExitStep, number> = {
  /**
   * Değerlendirmeden sonra: kullanıcı neye bastığını ve "Kaydedildi"
   * satırını okumadan ekran değişmesin. Kayıt bunu beklemez, çoktan yapıldı.
   */
  hold: 400,
  fade: 240,
};

/**
 * Sonuç ekranından idle'a yalnızca değerlendirmeyle dönülür: panel durur.
 * Yeni dönüş başladıysa beklenmez, panel söner.
 */
export function exitStepOf(
  leaving: "question" | "result" | null,
  phase: Phase,
): ExitStep {
  return leaving === "result" && phase === "idle" ? "hold" : "fade";
}
