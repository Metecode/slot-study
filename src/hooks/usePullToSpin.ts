import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HTMLAttributes, PointerEvent } from "react";

import { createPullGesture } from "../components/pullGesture";
import type { PullGesture } from "../components/pullGesture";
import { haptics } from "../platform/haptics";

/* ------------------------------------------------------------------ */
/* Makarayı aşağı çekerek çevirme — pointer olaylarını jeste bağlar     */
/* ------------------------------------------------------------------ */

export type PullToSpinOptions = {
  /** false iken jest başlamaz (dönüyor, cevap yazılıyor, kategori seçili değil). */
  enabled: boolean;
  /** false: eşik altında bırakılan şerit yerine anında gelir (Kapalı mod). */
  animated: boolean;
  onPull: (distance: number) => void;
  onSpin: () => void;
};

export type PullToSpin = {
  /** Eşik geçildi; bırakılırsa çevirir. */
  armed: boolean;
  /** Dönüş başlarken süren jesti ya da geri dönüşü bırakır; şerit olduğu yerde kalır. */
  stop: () => void;
  handlers: Pick<
    HTMLAttributes<HTMLElement>,
    "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onLostPointerCapture"
  >;
};

export function usePullToSpin(options: PullToSpinOptions): PullToSpin {
  const { enabled, animated } = options;
  const [armed, setArmed] = useState(false);

  // Jest ilk dokunuşta bir kez kurulur; geri çağrılar son render'ınkini bulur.
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const gestureRef = useRef<PullGesture | null>(null);
  useEffect(() => () => gestureRef.current?.stop(), []);

  const cancel = (event: PointerEvent) => gestureRef.current?.cancel(event.pointerId, animated);

  return {
    armed,
    stop: () => gestureRef.current?.stop(),
    handlers: {
      onPointerDown(event) {
        if (!enabled || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        gestureRef.current ??= createPullGesture({
          onPull: (distance) => latest.current.onPull(distance),
          onArmedChange: setArmed,
          onArmed: () => haptics.pullArmed(),
          onSpin: () => latest.current.onSpin(),
        });
        gestureRef.current.start(event.pointerId, event.clientY);
      },
      onPointerMove: (event) => gestureRef.current?.move(event.pointerId, event.clientY),
      onPointerUp: (event) => gestureRef.current?.release(event.pointerId, animated),
      onPointerCancel: cancel,
      // pointerup'tan sonra da gelir; o sırada jest zaten bitmiştir.
      onLostPointerCapture: cancel,
    },
  };
}
