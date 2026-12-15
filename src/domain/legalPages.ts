/* ------------------------------------------------------------------ */
/* Kullanım koşulları ve gizlilik politikası sayfalarının adresleri     */
/* ------------------------------------------------------------------ */

export type LegalPage = "terms" | "privacy";

/** Sayfaların yazıldığı diller. Arayüz bugün yalnızca Türkçe. */
export type LegalLocale = "tr" | "en";

const LIVE_ORIGIN = "https://slot.meteucar.com";

/** Sitedeki yol: Türkçe kökte (/terms), İngilizce altında (/terms/en). */
export function legalPagePath(page: LegalPage, locale: LegalLocale): string {
  return locale === "en" ? `/${page}/en` : `/${page}`;
}

/** Canlı sitedeki tam adres; mobil uygulamada göreli yol işe yaramaz. */
export function legalPageUrl(page: LegalPage, locale: LegalLocale): string {
  return `${LIVE_ORIGIN}${legalPagePath(page, locale)}`;
}
