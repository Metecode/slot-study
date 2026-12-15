import { reelPosition, reelSpeed } from "../domain/reelMotion";

/* ------------------------------------------------------------------ */
/* Tek makaranın dönüşü — requestAnimationFrame döngüsü                 */
/*                                                                     */
/* React ve DOM bilmez: konumu her karede bildirir, yazmayı çağırana    */
/* bırakır. Hareketin biçimi domain/reelMotion.ts'te.                   */
/* ------------------------------------------------------------------ */

export type ReelSpinOptions = {
  durationMs: number;
  /** Şeridin şu anki yeri, satır cinsinden; aşağı çekilmişse kesirli. */
  startRows: number;
  /** Şeridin duracağı yer, satır cinsinden. */
  endRows: number;
  /** rows: şeridin kayması; rowsPerMs: o anki hızı (bulanıklık için). */
  onFrame: (rows: number, rowsPerMs: number) => void;
  /** Ödeme çizgisindeki satır değişti; karede en fazla bir kez. */
  onRowPass: () => void;
  /** Dönüş bitti ya da atlandı; tam bir kez. */
  onDone: () => void;
};

export type ReelSpin = {
  /** Hemen sona atlar; onDone çağrılır. Bitmiş dönüşte etkisiz. */
  finish: () => void;
  /** Sessizce durdurur; onDone çağrılmaz. */
  cancel: () => void;
};

export function startReelSpin({
  durationMs,
  startRows,
  endRows,
  onFrame,
  onRowPass,
  onDone,
}: ReelSpinOptions): ReelSpin {
  // Saat ilk karede başlar: şeridin kurulması uzun sürdüyse bile ilk
  // kare ekrandakiyle aynı konumu çizer, makara atlayarak başlamaz.
  let startedAt: number | null = null;
  let frame: number | null = null;
  let active = true;
  let row = Math.round(startRows);

  function end() {
    active = false;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }

  function finish() {
    if (!active) return;
    end();
    onFrame(endRows, 0);
    onDone();
  }

  function step(now: number) {
    if (!active) return;
    startedAt ??= now;
    const progress = (now - startedAt) / durationMs;
    if (progress >= 1) {
      finish();
      return;
    }

    const rows = reelPosition(progress, startRows, endRows);
    onFrame(rows, reelSpeed(progress, startRows, endRows, durationMs));

    // Tık zamanlayıcıdan değil konumdan: sıklık hızı izler, atlanan
    // dönüşte kalan satırlar için tık yağmuru olmaz.
    const current = Math.round(rows);
    if (current !== row) {
      row = current;
      onRowPass();
    }
    frame = requestAnimationFrame(step);
  }

  frame = requestAnimationFrame(step);
  return { finish, cancel: end };
}
