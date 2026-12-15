import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TICK_MIN_GAP_MS } from "../domain/motion";

const synth = vi.hoisted(() => ({ playTick: vi.fn(), playSpin: vi.fn(), playStop: vi.fn(), playDue: vi.fn() }));
vi.mock("./sounds", () => synth);

let now = 0;

beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("machineSound", () => {
  it("sınırdan sık gelen satır tıklarını atlar, sınırda yeniden çalar", async () => {
    const { machineSound } = await import("./machineSound");
    machineSound.tick();
    now += TICK_MIN_GAP_MS - 1;
    machineSound.tick();
    expect(synth.playTick).toHaveBeenCalledTimes(1);

    now += 1;
    machineSound.tick();
    expect(synth.playTick).toHaveBeenCalledTimes(2);
  });

  it("dönüş ve duruş makara sırasını ve süre çarpanını sentezleyiciye iletir", async () => {
    const { machineSound } = await import("./machineSound");
    machineSound.spin(0.6);
    machineSound.stop(1, 0.6);
    expect(synth.playSpin).toHaveBeenCalledWith(0.6);
    expect(synth.playStop).toHaveBeenCalledWith(1, 0.6);
  });

  it("tekrar sesi duruş sesinden ayrıdır", async () => {
    const { machineSound } = await import("./machineSound");
    machineSound.due();
    expect(synth.playDue).toHaveBeenCalledTimes(1);
    expect(synth.playStop).not.toHaveBeenCalled();
  });
});
