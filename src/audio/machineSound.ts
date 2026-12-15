import { shouldPlayTick } from "./reelTicks";
import { playDue, playSpin, playStop, playTick } from "./sounds";

/* ------------------------------------------------------------------ */
/* Makine sesi — uygulamanın gördüğü arayüz                             */
/*                                                                     */
/* Çağıranlar olayı söyler (satır geçti, dönüş başladı, makara durdu);  */
/* hangi sesin çalacağını arkadaki sentez bilir (sounds.ts). Ses seti   */
/* değişince yalnızca o değişir. Tık sınırı burada: setten bağımsız ve  */
/* iki makara için ortak.                                              */
/* ------------------------------------------------------------------ */

/** 0: kategori (sol), 1: konu (sağ). */
export type ReelIndex = 0 | 1;

export type MachineSound = {
  /** Bir satır ödeme çizgisinden geçti. Çok sık gelen tıklar atlanır. */
  tick: () => void;
  /** Dönüş başladı. scale: süre çarpanı (domain/spinTiming.ts soundScale). */
  spin: (scale?: number) => void;
  /** Bir makara durdu. */
  stop: (reelIndex: ReelIndex, scale?: number) => void;
  /** Gelen soru tekrar zamanı gelmiş bir soru. */
  due: () => void;
};

/** Son tık zamanı (ms); makaralar paylaşır. */
let lastTickAt: number | null = null;

export const machineSound: MachineSound = {
  tick() {
    const now = performance.now();
    if (!shouldPlayTick(now, lastTickAt)) return;
    lastTickAt = now;
    playTick();
  },
  spin: playSpin,
  // Bugünkü sentez iki makarada aynı sesi veriyor; sıra, ses seti için taşınıyor.
  stop: (_reelIndex, scale) => playStop(scale),
  due: playDue,
};
