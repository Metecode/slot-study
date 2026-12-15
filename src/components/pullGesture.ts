import { PULL_RETURN_MS } from "../domain/motion";
import { isPullArmed, pullDistance } from "../domain/pull";
import { easeOutQuart } from "../domain/reelMotion";

/* ------------------------------------------------------------------ */
/* Aşağı çekme jestinin durumu                                         */
/*                                                                     */
/* React ve DOM bilmez: parmağın yerini alır, çekmeyi bildirir. Olayları */
/* usePullToSpin bağlar.                                                */
/* ------------------------------------------------------------------ */

export type PullCallbacks = {
  /** Çekme değişti (px); şerit ve gösterge bununla çizilir. */
  onPull: (distance: number) => void;
  /** Eşiğin hangi tarafında; yalnızca değişince. */
  onArmedChange: (armed: boolean) => void;
  /** Eşik bu jestte ilk kez geçildi. */
  onArmed: () => void;
  /** Eşiğin ötesinde bırakıldı. Şerit bırakıldığı yerde. */
  onSpin: () => void;
};

export type PullGesture = {
  start: (pointerId: number, y: number) => void;
  move: (pointerId: number, y: number) => void;
  /** Parmak kalktı. animated false ise geri dönüş anında. */
  release: (pointerId: number, animated: boolean) => void;
  /** Sistem jesti aldı (kaydırma, bildirim, çağrı): çevirmez, yerine döner. */
  cancel: (pointerId: number, animated: boolean) => void;
  /** Dönüş başka yoldan başladı ya da bileşen kalktı: şeride dokunmadan bırakır. */
  stop: () => void;
};

export function createPullGesture(callbacks: PullCallbacks): PullGesture {
  let pointer: number | null = null;
  let originY = 0;
  let distance = 0;
  let armed = false;
  let announced = false;
  let frame: number | null = null;

  function setArmed(next: boolean) {
    if (next === armed) return;
    armed = next;
    callbacks.onArmedChange(next);
  }

  function setDistance(next: number) {
    distance = next;
    callbacks.onPull(next);
  }

  function stopReturn() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }

  function returnToRest(animated: boolean) {
    setArmed(false);
    if (distance === 0) return;
    if (!animated) {
      setDistance(0);
      return;
    }
    const from = distance;
    let startedAt: number | null = null;
    const step = (now: number) => {
      startedAt ??= now;
      const progress = Math.min(1, (now - startedAt) / PULL_RETURN_MS);
      frame = progress < 1 ? requestAnimationFrame(step) : null;
      setDistance(progress < 1 ? from * (1 - easeOutQuart(progress)) : 0);
    };
    frame = requestAnimationFrame(step);
  }

  return {
    start(pointerId, y) {
      // İkinci parmak jesti devralmasın.
      if (pointer !== null) return;
      stopReturn();
      pointer = pointerId;
      // Şerit henüz yerine dönüyorsa yeni jest onu kaldığı yerden alır, sıçramaz.
      originY = y - distance;
      announced = false;
    },

    move(pointerId, y) {
      if (pointerId !== pointer) return;
      setDistance(pullDistance(y - originY));
      const now = isPullArmed(distance);
      if (now && !announced) {
        announced = true;
        callbacks.onArmed();
      }
      setArmed(now);
    },

    release(pointerId, animated) {
      if (pointerId !== pointer) return;
      pointer = null;
      if (armed) callbacks.onSpin();
      else returnToRest(animated);
    },

    cancel(pointerId, animated) {
      if (pointerId !== pointer) return;
      pointer = null;
      returnToRest(animated);
    },

    stop() {
      stopReturn();
      pointer = null;
      distance = 0;
      setArmed(false);
    },
  };
}
