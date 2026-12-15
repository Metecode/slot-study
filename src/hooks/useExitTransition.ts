import { useEffect, useState } from "react";

import { EXIT_STEP_MS } from "../components/stageExit";
import type { ExitStep } from "../components/stageExit";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

/* ------------------------------------------------------------------ */
/* Ekran geçişi — sökülen içeriği çıkış animasyonu kadar ayakta tutar  */
/* ------------------------------------------------------------------ */

export type Exiting<T> = { value: T; step: ExitStep };

/**
 * `key` değiştiğinde, bir önceki `value`'yu çıkışı bitene kadar döndürmeye
 * devam eder. Çağıran taraf eskisini ve yenisini birlikte render ederse
 * biri sönerken diğeri girebilir.
 *
 * `stepOf` çıkan içeriğin bekleyip beklemeyeceğini söyler ve her render'da
 * yeniden sorulur: bekleme sürerken cevap "fade"e dönerse bekleme kesilir.
 *
 * Eski değer state'te tutuluyor, ref'te değil: sonraki render'lar üstüne
 * yazmasın, çıkan içerik sönerken değişmesin.
 *
 * Hareket azaltma açıkken çıkış hiç beklenmez, eski içerik anında gider.
 */
export function useExitTransition<T>(
  key: string,
  value: T,
  stepOf: (leaving: T) => ExitStep,
): Exiting<T> | null {
  const reduced = usePrefersReducedMotion();
  const [previous, setPrevious] = useState({ key, value });
  // Her geçişte yeni nesne: arka arkaya aynı değerle geçiş olsa bile kimlik
  // değişsin, aşağıdaki efekt sayacı yeniden kursun.
  const [exiting, setExiting] = useState<Exiting<T> | null>(null);

  // Render sırasında düzeltme: prop değişince state'i uyarlamanın React
  // tarafından önerilen yolu bu. Efekte alınsaydı bir kare geç kalırdı,
  // çıkan içerik bir an tamamen kaybolurdu.
  if (previous.key !== key) {
    setPrevious({ key, value });
    setExiting(reduced ? null : { value: previous.value, step: stepOf(previous.value) });
  } else if (exiting?.step === "hold" && stepOf(exiting.value) === "fade") {
    setExiting({ value: exiting.value, step: "fade" });
  }

  useEffect(() => {
    if (!exiting) return;
    const timer = setTimeout(
      () => setExiting(exiting.step === "hold" ? { value: exiting.value, step: "fade" } : null),
      EXIT_STEP_MS[exiting.step],
    );
    // Sökülme ve arka arkaya gelen geçişler: bekleyen sayaç kalmasın.
    return () => clearTimeout(timer);
  }, [exiting]);

  return exiting;
}
