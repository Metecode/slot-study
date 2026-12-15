import type { LegalPage } from "../domain/legalPages";
import { LegalLink } from "./LegalLink";
import { ExternalLinkIcon } from "./result/icons";
import rowStyles from "./SettingRow.module.css";
import styles from "./SettingLinkRow.module.css";

/* ------------------------------------------------------------------ */
/* Ayarlar satırı — yasal sayfaya bağlantı                              */
/*                                                                     */
/* Satırın tamamı bağlantı: dokunma alanı anahtarlı satırlarla aynı.    */
/* İkon, uygulamadan çıkılıp tarayıcının açılacağını söyler.            */
/* ------------------------------------------------------------------ */

export type SettingLinkRowProps = {
  page: LegalPage;
  label: string;
};

export function SettingLinkRow({ page, label }: SettingLinkRowProps) {
  return (
    <LegalLink page={page} className={`${rowStyles.row} ${styles.row}`}>
      <span className={`${rowStyles.text} ${rowStyles.label}`}>{label}</span>
      <ExternalLinkIcon className={styles.icon} />
    </LegalLink>
  );
}
