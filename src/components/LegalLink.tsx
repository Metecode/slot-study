import type { ReactNode } from "react";

import { legalPagePath, legalPageUrl } from "../domain/legalPages";
import type { LegalLocale, LegalPage } from "../domain/legalPages";
import { platformFeatures } from "../platform";

/* ------------------------------------------------------------------ */
/* Koşullar ve gizlilik bağlantısı — web'de göreli, native'de canlı site */
/* ------------------------------------------------------------------ */

export type LegalLinkProps = {
  page: LegalPage;
  /** Arayüz Türkçe; başka dil yalnızca metni o dilde olan yerlerde verilir. */
  locale?: LegalLocale;
  className: string;
  /** Görünen metin kısaltılmışsa tam ad. */
  "aria-label"?: string;
  children: ReactNode;
};

export function LegalLink({ page, locale = "tr", className, "aria-label": ariaLabel, children }: LegalLinkProps) {
  return platformFeatures.sameOriginPages ? (
    /* Statik sayfa, React'in dışında: tam sayfa geçişi. Service worker bu
       yolları SPA yedeğine düşürmüyor (vite.config.ts, staticPagePaths). */
    <a className={className} href={legalPagePath(page, locale)} aria-label={ariaLabel}>
      {children}
    </a>
  ) : (
    /* Native: dış adres, Capacitor sistem tarayıcısında açar
       (bkz. platformFeatures.sameOriginPages). */
    <a
      className={className}
      href={legalPageUrl(page, locale)}
      target="_blank"
      rel="noreferrer"
      aria-label={ariaLabel}
    >
      {children}
    </a>
  );
}
