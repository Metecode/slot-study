import type { Ref } from "react";

import { SoundHint } from "./SoundHint";
import { SoundToggle } from "./SoundToggle";
import styles from "./SpinControls.module.css";

/* ------------------------------------------------------------------ */
/* Makaranın altındaki kontroller: ipucu satırı, hoparlör, Çevir        */
/* ------------------------------------------------------------------ */

const PULL_HINT = "Makarayı aşağı çek ya da Çevir'e bas";
const ARMED_HINT = "Bırak, çevirsin";

export type SpinControlsProps = {
  spinning: boolean;
  canSpin: boolean;
  /**
   * Çevirmek bu ekranın birincil eylemi mi. Sonuç ekranında çevirmek
   * mümkün ama birincil eylem "Biliyordum"; düğme orada nötr kalır.
   */
  primary: boolean;
  /** Aşağı çekme eşiği geçti; ipucu buna göre. */
  pullArmed: boolean;
  /** Çekme göstergesinin dolan kısmı; Machine her karede scaleX yazar. */
  pullFillRef: Ref<HTMLSpanElement>;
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
  pullArmed,
  pullFillRef,
  soundEnabled,
  onSoundChange,
  soundHintKey,
  onSpin,
}: SpinControlsProps) {
  return (
    <div className={styles.root}>
      <div className={styles.hintRow} data-idle={!canSpin}>
        <span className={styles.pullTrack} aria-hidden="true">
          <span ref={pullFillRef} className={styles.pullFill} />
        </span>
        {/* İki metin üst üste, biri görünmez: metin değişince satır kaymaz. */}
        <p className={styles.hints}>
          <span data-shown={!pullArmed}>{PULL_HINT}</span>
          <span data-shown={pullArmed}>{ARMED_HINT}</span>
        </p>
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
