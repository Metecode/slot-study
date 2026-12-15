import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startReelSpin } from "./reelSpin";

/* Kareleri elle ilerleten sahte requestAnimationFrame. */
let queue = new Map<number, FrameRequestCallback>();
let nextId = 0;

function frame(now: number) {
  const callbacks = [...queue.values()];
  queue.clear();
  for (const callback of callbacks) callback(now);
}

beforeEach(() => {
  queue = new Map();
  nextId = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    queue.set(++nextId, callback);
    return nextId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => queue.delete(id));
});

afterEach(() => vi.unstubAllGlobals());

function spin(endRows = 8, startRows = 0) {
  const spies = { onFrame: vi.fn(), onRowPass: vi.fn(), onDone: vi.fn() };
  return { ...spies, reel: startReelSpin({ durationMs: 560, startRows, endRows, ...spies }) };
}

describe("startReelSpin", () => {
  it("ilk kare geç gelse de şerit yerinden başlar", () => {
    const { onFrame } = spin();
    frame(5000);
    expect(onFrame).toHaveBeenCalledTimes(1);
    expect(onFrame.mock.calls[0][0]).toBe(0);
  });

  it("çekilmiş şerit bırakıldığı yerden başlar", () => {
    const { onFrame } = spin(8, 0.4);
    frame(0);
    expect(onFrame.mock.calls[0][0]).toBe(0.4);
  });

  it("süre dolunca tam hedefte durur ve bir kez bildirir", () => {
    const { onFrame, onDone } = spin();
    for (let now = 0; now <= 700; now += 16) frame(now);
    expect(onFrame.mock.lastCall).toEqual([8, 0]);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(queue.size).toBe(0);
  });

  it("her satır geçişinde bir kez bildirir", () => {
    const { onRowPass } = spin();
    for (let now = 0; now <= 700; now += 1) frame(now);
    expect(onRowPass).toHaveBeenCalledTimes(8);
  });

  it("atlama hedefe götürür; tekrar atlama ve sonraki kareler etkisiz, tık yağmuru yok", () => {
    const { onFrame, onRowPass, onDone, reel } = spin();
    frame(0);
    reel.finish();
    reel.finish();
    frame(16);
    expect(onFrame.mock.lastCall).toEqual([8, 0]);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onRowPass).not.toHaveBeenCalled();
  });

  it("iptal edilen dönüş bitişi bildirmez", () => {
    const { onDone, reel } = spin();
    frame(0);
    reel.cancel();
    reel.finish();
    frame(1000);
    expect(onDone).not.toHaveBeenCalled();
  });
});
