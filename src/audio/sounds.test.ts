import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { playDue, playSpin, playStop, playTick } from "./sounds";

/* ------------------------------------------------------------------ */
/* Sahte ses grafiği: sentezin kurduğu node'ları ve zarfları kaydeder   */
/* ------------------------------------------------------------------ */

const NOW = 2;
const DESTINATION = { name: "destination" };

type Ramp = { from: number; at: number; to: number; until: number };
type Voice = { kind: string; hz?: Ramp | number; q?: number; start: number; offset?: number; stop: number; envelope: Ramp; output: unknown };

const state = vi.hoisted(() => ({ graph: null as unknown }));
vi.mock("./audioContext", () => ({ getRunningGraph: () => state.graph }));

/** Yalnızca bir başlangıç değeri ve bir üstel rampa alan parametre. */
function fakeParam() {
  const ramp: Ramp = { from: NaN, at: NaN, to: NaN, until: NaN };
  return {
    ramp,
    value: 0,
    setValueAtTime: (from: number, at: number) => void Object.assign(ramp, { from, at }),
    exponentialRampToValueAtTime: (to: number, until: number) => void Object.assign(ramp, { to, until }),
  };
}

type FakeNode = { next?: FakeNode; connect: (next: FakeNode) => FakeNode; [key: string]: unknown };

function fakeNode(extra: object): FakeNode {
  const node: FakeNode = {
    ...extra,
    connect(next) {
      node.next = next;
      return next;
    },
  };
  return node;
}

let sources: FakeNode[] = [];
let nodeCount = 0;

function fakeGraph() {
  const create = (extra: object) => {
    nodeCount++;
    return fakeNode(extra);
  };
  const createSource = (extra: object) => {
    const node = create({
      ...extra,
      start: (at: number, offset?: number) => Object.assign(node, { startedAt: at, offset }),
      stop: (at: number) => Object.assign(node, { stoppedAt: at }),
    });
    sources.push(node);
    return node;
  };
  return {
    noise: { duration: 0.5 },
    context: {
      currentTime: NOW,
      destination: DESTINATION,
      createGain: () => create({ gain: fakeParam() }),
      createBiquadFilter: () => create({ type: "", frequency: { value: 0 }, Q: { value: 0 } }),
      createBufferSource: () => createSource({ buffer: null }),
      createOscillator: () => createSource({ type: "", frequency: fakeParam() }),
    },
  };
}

/** Çalan sesler: kaynak → (filtre) → kendi zarfı → çıkış. */
function voices(): Voice[] {
  return sources.map((source) => {
    const timing = { start: source.startedAt as number, stop: source.stoppedAt as number, offset: source.offset as number };
    const isNoise = "buffer" in source;
    const gain = (isNoise ? source.next!.next! : source.next!) as FakeNode & { gain: { ramp: Ramp } };
    const common = { ...timing, envelope: gain.gain.ramp, output: gain.next };
    if (!isNoise) return { kind: source.type as string, hz: (source.frequency as { ramp: Ramp }).ramp, ...common };
    const filter = source.next as unknown as { type: string; frequency: { value: number }; Q: { value: number } };
    return { kind: filter.type, hz: filter.frequency.value, q: filter.Q.value, ...common };
  });
}

/** Zarf: tepeden başlar, süre sonunda 0.0001'e iner. */
function decay(level: number, ms: number, delayMs = 0): Ramp {
  const at = NOW + delayMs / 1000;
  return { from: expect.closeTo(level, 6), at, to: 0.0001, until: expect.closeTo(at + ms / 1000, 6) };
}

beforeEach(() => {
  sources = [];
  nodeCount = 0;
  state.graph = fakeGraph();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Mekanik ses seti", () => {
  it("tick: 16 ms bandpass gürültü, 2400–3400 Hz arası", () => {
    for (const random of [0, 0.5, 1]) {
      vi.spyOn(Math, "random").mockReturnValue(random);
      playTick();
    }
    expect(voices().map((voice) => voice.hz)).toEqual([2400, 2900, 3400]);
    expect(voices()[0]).toMatchObject({ kind: "bandpass", q: 6, start: NOW, envelope: decay(0.9, 16) });
  });

  it("spin: 40 ms bandpass gürültü", () => {
    playSpin();
    expect(voices()).toHaveLength(1);
    expect(voices()[0]).toMatchObject({ kind: "bandpass", hz: 1600, q: 1, envelope: decay(0.35, 40) });
  });

  it.each([
    [0, 850, 115],
    [1, 1200, 150],
  ] as const)("stop(%i): lowpass %i Hz temas ve %i Hz'den 55'e düşen gövde", (reel, contactHz, bodyHz) => {
    playStop(reel);
    const [contact, body] = voices();
    expect(contact).toMatchObject({ kind: "lowpass", hz: contactHz, q: 1, start: NOW, envelope: decay(0.55, 50) });
    expect(body).toMatchObject({
      kind: "sine",
      start: NOW,
      hz: { from: bodyHz, at: NOW, to: 55, until: expect.closeTo(NOW + 0.13, 6) },
      envelope: decay(0.35, 130),
    });
  });

  it("due: 130 ms arayla iki zil, her biri temel ve üst ses", () => {
    playDue();
    const bells = voices();
    expect(bells.map((bell) => (bell.hz as Ramp).from)).toEqual([1319, 1319 * 2.76, 1760, 1760 * 2.76]);
    expect(bells.map((bell) => bell.envelope)).toEqual([
      decay(0.07, 800),
      decay(0.0175, 280),
      decay(0.07, 900, 130),
      decay(0.0175, 315, 130),
    ]);
    // Zil kaymaz: yalnızca başlangıç frekansı var.
    expect(bells.every((bell) => Number.isNaN((bell.hz as Ramp).to))).toBe(true);
  });

  it("Kısa modun çarpanı süreyi kısaltır, frekans ve seviye aynı kalır", () => {
    playSpin(0.6);
    playStop(0, 0.6);
    expect(voices().map((voice) => voice.envelope)).toEqual([decay(0.35, 24), decay(0.55, 30), decay(0.35, 78)]);
  });

  it("gürültü her çalımda rastgele yerden başlar ve arabelleğin içinde biter", () => {
    for (const random of [0, 0.999999]) {
      vi.spyOn(Math, "random").mockReturnValue(random);
      playTick();
      playSpin();
      playStop(0);
    }
    const noises = voices().filter((voice) => voice.kind !== "sine");
    const problems = noises.filter(({ offset = -1, start, stop }) => offset < 0 || offset + (stop - start) > 0.5);
    expect(problems).toEqual([]);
    expect(new Set(noises.map((voice) => voice.offset)).size).toBeGreaterThan(1);
  });

  it("her ses kendi zarfından doğrudan çıkışa gider ve zarfından sonra durur", () => {
    playTick();
    playSpin();
    playStop(1);
    playDue();
    const all = voices();
    expect(new Set(all.map((voice) => voice.envelope)).size).toBe(all.length);
    expect(all.filter((voice) => voice.output !== DESTINATION || voice.stop <= voice.envelope.until)).toEqual([]);
  });

  it("çalan context yoksa hiçbir node oluşmaz", () => {
    state.graph = null;
    playTick();
    playSpin();
    playStop(0);
    playDue();
    expect(nodeCount).toBe(0);
  });
});
