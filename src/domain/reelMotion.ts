import { REEL_OVERSHOOT_ROWS, REEL_TRAVEL_SHARE } from "./motion";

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
 * olarak 0, 1'de tam olarak endRows: kayan nokta artığı kalmaz.
 */
export function reelPosition(progress: number, endRows: number): number {
  const t = clamp01(progress);
  if (t === 1) return endRows;
  if (t < REEL_TRAVEL_SHARE) {
    return (endRows + REEL_OVERSHOOT_ROWS) * easeOutQuart(t / REEL_TRAVEL_SHARE);
  }
  const back = (t - REEL_TRAVEL_SHARE) / (1 - REEL_TRAVEL_SHARE);
  return endRows + REEL_OVERSHOOT_ROWS * (1 - easeInOutSine(back));
}
