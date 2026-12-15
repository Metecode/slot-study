import { isAppleTouchDevice } from "../domain/soundHint";
import type { DeviceInfo } from "../domain/soundHint";

/* ------------------------------------------------------------------ */
/* Makaranın hareket bulanıklığı bu cihazda açık mı                     */
/* ------------------------------------------------------------------ */

/**
 * iOS WebKit'te SVG filtresi sorun çıkarırsa false yapılır. Uygulamayı ve
 * bütün iOS tarayıcılarını birlikte kapsar: hepsi aynı motoru kullanıyor.
 */
const BLUR_ON_IOS = true;

export function supportsReelBlur(device: DeviceInfo, blurOnIos: boolean): boolean {
  return blurOnIos || !isAppleTouchDevice(device);
}

/** Sayfa ömrü boyunca değişmez. */
export const REEL_BLUR_ENABLED =
  typeof navigator !== "undefined" && supportsReelBlur(navigator, BLUR_ON_IOS);
