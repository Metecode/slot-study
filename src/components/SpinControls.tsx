import { SoundHint } from "./SoundHint";
import { SoundToggle } from "./SoundToggle";
import styles from "./SpinControls.module.css";

/* ------------------------------------------------------------------ */
/* Makaranın altındaki kontroller: ipucu satırı, hoparlör, Çevir        */
/* ------------------------------------------------------------------ */

export type SpinControlsProps = {
  spinning: boolean;
  canSpin: boolean;
  /**
   * Çevirmek bu ekranın birincil eylemi mi. Sonuç ekranında çevirmek
   * mümkün ama birincil eylem "Biliyordum"; düğme orada nötr kalır.
   */
  primary: boolean;
  soundEnabled: boolean;
  onSoundChange: (enabled: boolean) => void;
  /** iOS sessiz anahtar ipucu: 0 hiç, her artış ipucunu yeniden gösterir. */
  soundHintKey: number;
  onSpin: () => void;
};

export function SpinControls({
  spinning,
  canSpin,
  primary,
  soundEnabled,
  onSoundChange,
  soundHintKey,
  onSpin,
}: SpinControlsProps) {
  return (
    <div className={styles.root}>
      <div className={styles.hintRow}>
        <div className={styles.sound}>
          <SoundToggle enabled={soundEnabled} onChange={onSoundChange} />
          {/* Canlı bölge hep yerinde; ipucu ses kapanınca hemen kalkar. */}
          <div role="status">
            {soundEnabled && soundHintKey > 0 && <SoundHint key={soundHintKey} />}
          </div>
        </div>
      </div>

      <button
        type="button"
        className={primary ? `${styles.spin} ${styles.primary}` : styles.spin}
        disabled={spinning || !canSpin}
        onClick={onSpin}
      >
        {spinning ? "Çevriliyor…" : "Çevir"}
      </button>
    </div>
  );
}
