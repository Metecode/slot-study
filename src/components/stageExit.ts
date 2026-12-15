import { RATING_HOLD_MS, STAGE_EXIT_MS } from "../domain/motion";
import type { Phase } from "../domain/session";

/* ------------------------------------------------------------------ */
/* Sahneden çıkan ekranın adımları                                     */
/* ------------------------------------------------------------------ */

/** hold: olduğu gibi durur, erişilebilir. fade: söner ve etkisizdir (inert). */
export type ExitStep = "hold" | "fade";

export const EXIT_STEP_MS: Record<ExitStep, number> = {
  hold: RATING_HOLD_MS,
  fade: STAGE_EXIT_MS,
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
