import { useEffect, useRef } from "react";

import type { ReelIndex } from "../audio/machineSound";
import { DUE_FEEDBACK_DELAY_MS, RESULT_FEEDBACK_GAP_MS } from "../domain/motion";
import { createFeedbackGate } from "../domain/resultFeedback";
import type { SpinPlan } from "../domain/spinTiming";
import { haptics } from "../platform/haptics";
import { useMachineSound } from "./useMachineSound";

/* ------------------------------------------------------------------ */
/* Dönüşün sesi ve titreşimi — moda göre, tek kapıdan                   */
/*                                                                     */
/* Hangi geri bildirimin çalacağını plan söyler (domain/spinTiming.ts): */
/* Kapalı modda başlangıç sesi, titreşimi ve tıklar yok. Sonuç (duruş)  */
/* sesi ve titreşimi her modda var ama kapıdan geçer: iki tambur aynı    */
/* anda durduğunda (atlama, Kapalı) bir kez çalar.                      */
/* ------------------------------------------------------------------ */

export type SpinFeedback = {
  /** Çeviren kullanıcı hareketinin içinde: ses context'i burada açılır. */
  unlock: () => void;
  /** Çekiliş bildirildi. */
  spinStarted: (plan: SpinPlan) => void;
  /** Satır tıkı; dinleyici yoksa undefined (Drum şeridi hiç izlemez). */
  rowPass: (plan: SpinPlan) => (() => void) | undefined;
  /** Bir tambur durdu. */
  reelStopped: (plan: SpinPlan, reelIndex: ReelIndex) => void;
  /** Makaralar durdu ve gelen soru bir tekrar; her modda, duruştan az sonra çalar. */
  reviewArrived: () => void;
};

export function useSpinFeedback(soundEnabled: boolean): SpinFeedback {
  const sound = useMachineSound(soundEnabled);
  // Kapı oturum boyunca tek: aralık ölçüsü zaman, çekişler arası sıfırlamaya gerek yok.
  const gateRef = useRef(createFeedbackGate(RESULT_FEEDBACK_GAP_MS));

  const dueTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(dueTimerRef.current), []);

  return {
    unlock: sound.unlock,
    spinStarted(plan) {
      clearTimeout(dueTimerRef.current);
      if (!plan.startFeedback) return;
      // Ses ve titreşim aynı anda: dönüşün başladığı tek an burası.
      sound.spin(plan.soundScale);
      haptics.spinStart();
    },
    rowPass(plan) {
      return soundEnabled && plan.ticks ? sound.tick : undefined;
    },
    reelStopped(plan, reelIndex) {
      if (!gateRef.current(performance.now())) return;
      sound.stop(reelIndex, plan.soundScale);
      haptics.reelStop();
    },
    reviewArrived() {
      clearTimeout(dueTimerRef.current);
      dueTimerRef.current = setTimeout(() => {
        sound.due();
        haptics.notify();
      }, DUE_FEEDBACK_DELAY_MS);
    },
  };
}
