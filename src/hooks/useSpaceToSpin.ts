import { useEffect, useEffectEvent, useRef } from "react";

import { isFreeSpacePress } from "../components/spaceKey";

/**
 * Boşluk tuşu çevirir. `enabled` yalnızca başlangıç ekranında true olmalı:
 * sonuç ekranında çevirmek değerlendirmeyi atlar, cevap kaydedilmezdi;
 * orada Boşluk sayfayı kaydırır.
 */
export function useSpaceToSpin(enabled: boolean, onSpin: () => void): void {
  // Çeviren basış hâlâ sürüyor: tekrarları sayfayı kaydırmasın.
  const heldRef = useRef(false);

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat) {
      if (heldRef.current && event.code === "Space") event.preventDefault();
      return;
    }
    heldRef.current = false;
    if (!enabled || !isFreeSpacePress(event)) return;
    // Modal diyalogda odak gövdede kalmış olabilir.
    if (document.querySelector("dialog[open]")) return;
    heldRef.current = true;
    event.preventDefault();
    onSpin();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
