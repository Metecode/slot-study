import {
  REEL_BLUR_FRAME_MS,
  REEL_BLUR_MAX_PX,
  REEL_BLUR_PER_FRAME,
  REEL_OVERSHOOT_ROWS,
  REEL_TRAVEL_SHARE,
} from "./motion";

/* ------------------------------------------------------------------ */
/* Makaranın hareketi — zamandan konuma, saf hesap                      */
/*                                                                     */
/* İki evre: sürenin REEL_TRAVEL_SHARE kadarında easeOutQuart ile       */
/* hedefin REEL_OVERSHOOT_ROWS ötesine, kalanında sinüsle geri.         */
/* Evrelerin birleştiği yerde hız iki yanda da sıfır: kırılma yok.      */
/* Konum satır cinsinden; piksel ve DOM bilmez.                        */
/* ------------------------------------------------------------------ */

function clamp01(t: number): number {
  return Math.min(1, Math.max(0, t));
}

/** Hızlı başlar, hedefe yaklaşırken uzun uzun yavaşlar. */
export function easeOutQuart(t: number): number {
  return 1 - (1 - t) ** 4;
}

/** 0'dan 1'e yarım kosinüs: iki ucu da yumuşak. */
export function easeInOutSine(t: number): number {
  return (1 - Math.cos(Math.PI * t)) / 2;
}

/**
 * Dönüşün `progress` (0-1) anında şeridin kaç satır kaydığı. 0'da tam
 * olarak startRows, 1'de tam olarak endRows: kayan nokta artığı kalmaz.
 */
export function reelPosition(progress: number, startRows: number, endRows: number): number {
  const t = clamp01(progress);
  if (t === 1) return endRows;
  if (t < REEL_TRAVEL_SHARE) {
    const span = endRows + REEL_OVERSHOOT_ROWS - startRows;
    return startRows + span * easeOutQuart(t / REEL_TRAVEL_SHARE);
  }
  const back = (t - REEL_TRAVEL_SHARE) / (1 - REEL_TRAVEL_SHARE);
  return endRows + REEL_OVERSHOOT_ROWS * (1 - easeInOutSine(back));
}

/** reelPosition'ın anlık hızı: satır/ms, yönsüz. Dönüşün sonunda 0. */
export function reelSpeed(
  progress: number,
  startRows: number,
  endRows: number,
  durationMs: number,
): number {
  const t = clamp01(progress);
  if (t === 1 || !(durationMs > 0)) return 0;
  if (t < REEL_TRAVEL_SHARE) {
    const span = endRows + REEL_OVERSHOOT_ROWS - startRows;
    return (span * 4 * (1 - t / REEL_TRAVEL_SHARE) ** 3) / (REEL_TRAVEL_SHARE * durationMs);
  }
  const settleShare = 1 - REEL_TRAVEL_SHARE;
  const back = (t - REEL_TRAVEL_SHARE) / settleShare;
  return (REEL_OVERSHOOT_ROWS * (Math.PI / 2) * Math.sin(Math.PI * back)) / (settleShare * durationMs);
}

/** Hıza göre dikey bulanıklık (stdDeviation, px). */
export function reelBlurPx(rowsPerMs: number, rowHeightPx: number): number {
  const pxPerFrame = rowsPerMs * rowHeightPx * REEL_BLUR_FRAME_MS;
  return Math.min(REEL_BLUR_MAX_PX, pxPerFrame * REEL_BLUR_PER_FRAME);
}
