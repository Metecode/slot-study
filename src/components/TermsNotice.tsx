import type { LegalLocale } from "../domain/legalPages";
import { LegalLink } from "./LegalLink";
import styles from "./TermsNotice.module.css";

/* ------------------------------------------------------------------ */
/* Giriş düğmesinin altındaki kabul notu                                */
/* ------------------------------------------------------------------ */

/*
  Koşullar bu notla kabul edilir; sunucu hesabı oluştururken sürümü ve
  zamanı kaydeder (backend TermsVersion). Gizlilik politikası için onay
  istenmez, yalnızca bağlantı verilir: KVKK'da aydınlatma onaylatılmaz.
  Bu yüzden onay kutusu yok, eklenmez.

  Platformu bilmez: mobilde giriş geldiğinde aynı bileşen kullanılır,
  bağlantının nasıl açılacağı LegalLink'te.
*/

export type TermsNoticeProps = {
  locale?: LegalLocale;
};

export function TermsNotice({ locale = "tr" }: TermsNoticeProps) {
  if (locale === "en") {
    return (
      <p className={styles.notice} lang="en">
        By continuing you agree to the{" "}
        <LegalLink page="terms" locale="en" className={styles.link}>
          Terms of Use
        </LegalLink>
        . See the{" "}
        <LegalLink page="privacy" locale="en" className={styles.link}>
          Privacy Policy
        </LegalLink>{" "}
        for how your data is processed.
      </p>
    );
  }

  return (
    <p className={styles.notice}>
      Devam ederek{" "}
      <LegalLink page="terms" className={styles.link}>
        Kullanım Koşulları
      </LegalLink>
      'nı kabul etmiş olursun. Verilerinin nasıl işlendiği{" "}
      <LegalLink page="privacy" className={styles.link}>
        Gizlilik Politikası
      </LegalLink>
      'nda.
    </p>
  );
}
