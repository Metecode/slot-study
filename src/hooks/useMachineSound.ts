import { useCallback, useLayoutEffect, useRef } from "react";

import { ensureAudioReady } from "../audio/audioContext";
import { machineSound } from "../audio/machineSound";
import type { MachineSound, ReelIndex } from "../audio/machineSound";

/* ------------------------------------------------------------------ */
/* Makine sesinin React tarafı: açık/kapalı kontrolü tek yerde         */
/*                                                                     */
/* Ses modülü React bilmiyor; burası yalnızca tercihi okuyup doğru     */
/* anda doğru fonksiyonu çağırıyor. Dönen fonksiyonlar kararlı: tercih */
/* ref'ten okunduğu için dönüş ortasında kapatılan ses hemen susar,    */
/* Drum'a giden geri çağrılar yeniden oluşmaz.                         */
/* ------------------------------------------------------------------ */

export type MachineSoundControls = MachineSound & {
  /**
   * Çeviren kullanıcı hareketinde (click, keydown, pointerup) çağrılır: context
   * burada açılır. Ses varsayılan açık olduğu için çoğu kullanıcıda ilk kilit burası.
   */
  unlock: () => void;
};

export function useMachineSound(enabled: boolean): MachineSoundControls {
  const enabledRef = useRef(enabled);
  // Render sırasında ref yazılmaz; boyamadan önce eşitlenir, tıklama
  // ya da kare geri çağrısı her zaman güncel değeri görür.
  useLayoutEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const unlock = useCallback(() => {
    if (enabledRef.current) ensureAudioReady();
  }, []);
  const spin = useCallback((scale?: number) => {
    if (enabledRef.current) machineSound.spin(scale);
  }, []);
  const tick = useCallback(() => {
    if (enabledRef.current) machineSound.tick();
  }, []);
  const stop = useCallback((reelIndex: ReelIndex, scale?: number) => {
    if (enabledRef.current) machineSound.stop(reelIndex, scale);
  }, []);

  const due = useCallback(() => {
    if (enabledRef.current) machineSound.due();
  }, []);

  return { unlock, tick, spin, stop, due };
}
