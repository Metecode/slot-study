import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PULL_RETURN_MS } from "../domain/motion";
import { createPullGesture } from "./pullGesture";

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

const FINGER = 1;

function setup() {
  const spies = {
    onPull: vi.fn<(distance: number) => void>(),
    onArmedChange: vi.fn<(armed: boolean) => void>(),
    onArmed: vi.fn(),
    onSpin: vi.fn(),
  };
  return { ...spies, gesture: createPullGesture(spies) };
}

describe("createPullGesture", () => {
  it("eşiğin ötesinde bırakınca bir kez çevirir, şeridi geri götürmez", () => {
    const { gesture, onSpin, onPull } = setup();
    gesture.start(FINGER, 100);
    gesture.move(FINGER, 190);
    gesture.release(FINGER, true);
    gesture.release(FINGER, true);

    expect(onSpin).toHaveBeenCalledTimes(1);
    expect(onPull.mock.lastCall).toEqual([90]);
    expect(queue.size).toBe(0);
  });

  it("eşiğin altında bırakınca çevirmez, 260 ms'de aşmadan yerine döner", () => {
    const { gesture, onSpin, onPull } = setup();
    gesture.start(FINGER, 100);
    gesture.move(FINGER, 160);
    gesture.release(FINGER, true);
    onPull.mockClear();
    for (let now = 0; now < PULL_RETURN_MS; now += 10) frame(now);
    expect(onPull.mock.lastCall?.[0]).toBeGreaterThan(0);
    frame(PULL_RETURN_MS);

    const path = onPull.mock.calls.map(([distance]) => distance);
    expect(path.filter((value, i) => value < 0 || (i > 0 && value > path[i - 1]))).toEqual([]);
    expect(path.at(-1)).toBe(0);
    expect(queue.size).toBe(0);
    expect(onSpin).not.toHaveBeenCalled();
  });

  it("animasyonsuz dönüş anında", () => {
    const { gesture, onPull } = setup();
    gesture.start(FINGER, 0);
    gesture.move(FINGER, 60);
    gesture.release(FINGER, false);
    expect(onPull.mock.lastCall).toEqual([0]);
    expect(queue.size).toBe(0);
  });

  it("eşik ileri geri geçilse de jest başına bir kez bildirilir", () => {
    const { gesture, onArmed, onArmedChange, onSpin } = setup();
    gesture.start(FINGER, 0);
    for (const y of [80, 40, 90, 30]) gesture.move(FINGER, y);
    expect(onArmed).toHaveBeenCalledTimes(1);
    expect(onArmedChange.mock.calls.map(([armed]) => armed)).toEqual([true, false, true, false]);

    // Vazgeçildi: eşiğin altına dönüp bırakınca çevirmez.
    gesture.release(FINGER, false);
    expect(onSpin).not.toHaveBeenCalled();

    gesture.start(FINGER, 0);
    gesture.move(FINGER, 80);
    expect(onArmed).toHaveBeenCalledTimes(2);
  });

  it("sistem iptal ederse eşik geçilmiş olsa da çevirmez", () => {
    const { gesture, onSpin, onArmedChange, onPull } = setup();
    gesture.start(FINGER, 0);
    gesture.move(FINGER, 100);
    gesture.cancel(FINGER, false);
    expect(onSpin).not.toHaveBeenCalled();
    expect(onArmedChange.mock.lastCall).toEqual([false]);
    expect(onPull.mock.lastCall).toEqual([0]);
  });

  it("ikinci parmak yok sayılır", () => {
    const { gesture, onPull, onSpin } = setup();
    gesture.start(FINGER, 0);
    gesture.start(2, 500);
    gesture.move(2, 900);
    gesture.release(2, true);
    expect(onPull).not.toHaveBeenCalled();
    expect(onSpin).not.toHaveBeenCalled();
  });

  it("yerine dönerken yakalanan şerit kaldığı yerden sürer", () => {
    const { gesture, onPull } = setup();
    gesture.start(FINGER, 0);
    gesture.move(FINGER, 60);
    gesture.release(FINGER, true);
    frame(0);
    frame(50);
    const caught = onPull.mock.lastCall?.[0] ?? 0;
    expect(caught).toBeGreaterThan(0);

    gesture.start(FINGER, 300);
    expect(queue.size).toBe(0);
    gesture.move(FINGER, 301);
    expect(onPull.mock.lastCall?.[0]).toBeCloseTo(caught + 1, 6);
  });

  it("stop dönüşü keser, şeride dokunmaz", () => {
    const { gesture, onPull } = setup();
    gesture.start(FINGER, 0);
    gesture.move(FINGER, 60);
    gesture.release(FINGER, true);
    onPull.mockClear();
    gesture.stop();
    frame(100);
    expect(onPull).not.toHaveBeenCalled();
  });
});
