import { PULL_MAX_PX, PULL_RESISTANCE, PULL_THRESHOLD_PX } from "./motion";

/* ------------------------------------------------------------------ */
/* Makarayı aşağı çekme — parmağın yolundan şeridin kaymasına, saf hesap */
/*                                                                     */
/* "Çekme" parmağın dikey yolu (px); şerit onu dirençle izler.          */
/* ------------------------------------------------------------------ */

/** Parmağın başlangıçtan dikey uzaklığı; yukarısı sayılmaz, fazlası kesilir. */
export function pullDistance(deltaY: number): number {
  return Math.min(PULL_MAX_PX, Math.max(0, deltaY));
}

/** Şeridin aşağı kayması (px). */
export function pullOffsetPx(distance: number): number {
  return distance * PULL_RESISTANCE;
}

/** Göstergenin doluluğu, 0-1; eşikte tam dolar. */
export function pullProgress(distance: number): number {
  return Math.min(1, distance / PULL_THRESHOLD_PX);
}

/** Şimdi bırakılırsa çevirir mi. */
export function isPullArmed(distance: number): boolean {
  return distance >= PULL_THRESHOLD_PX;
}
