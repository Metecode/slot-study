import { TICK_MIN_GAP_MS } from "../domain/motion";

/* ------------------------------------------------------------------ */
/* Tambur tıkları — saf hesap                                          */
/*                                                                     */
/* Tık sabit bir zamanlayıcıyla değil, ödeme çizgisindeki satır         */
/* değişince gelir (components/reelSpin.ts): hızlı dönüşte sık,         */
/* yavaşlarken seyrek. Burası yalnızca çok sık gelenleri eler.          */
/* ------------------------------------------------------------------ */

/**
 * Bu tık çalınsın mı? Önceki tıktan TICK_MIN_GAP_MS geçmediyse hayır.
 * Hiç tık çalınmamışsa (lastTickAt null) her zaman evet.
 */
export function shouldPlayTick(
  now: number,
  lastTickAt: number | null,
  minGapMs: number = TICK_MIN_GAP_MS,
): boolean {
  return lastTickAt === null || now - lastTickAt >= minGapMs;
}
