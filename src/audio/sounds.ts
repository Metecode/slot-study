import { DUE_SOUND, SOUND_SILENCE, SOUND_TAIL_MS, SPIN_SOUND, STOP_SOUND, TICK_SOUND } from "../domain/motion";
import type { NoiseSpec, ToneSpec } from "../domain/motion";
import { getRunningGraph } from "./audioContext";
import type { AudioGraph } from "./audioContext";

/* ------------------------------------------------------------------ */
/* Makine sesleri — Mekanik set, sentez, dosya yok                     */
/*                                                                     */
/* Burada yalnızca iki kaynak var: filtrelenmiş gürültü ve sinüs. Hangi */
/* sesin hangi frekans, süre ve seviyeyle çaldığı domain/motion.ts'te.  */
/* Context yoksa ya da çalışmıyorsa hiçbir node oluşmaz.               */
/* Referans: docs/prototypes/slot-modern.html (Mekanik).               */
/* ------------------------------------------------------------------ */

/**
 * Her sesin kendi zarfı: başlangıç seviyesinden üstel sönüm. Atak yok,
 * ses tepeden başlar. Üstel rampa sıfıra inemediği için hedef SOUND_SILENCE.
 */
function envelope(graph: AudioGraph, start: number, level: number, duration: number): GainNode {
  const gain = graph.context.createGain();
  gain.gain.setValueAtTime(level, start);
  gain.gain.exponentialRampToValueAtTime(SOUND_SILENCE, start + duration);
  gain.connect(graph.context.destination);
  return gain;
}

/** Zarf bittikten sonra kaynak durur; pay, sönümün ucu kesilmesin diye. */
const stopTime = (start: number, duration: number) => start + duration + SOUND_TAIL_MS / 1000;

function playNoise(graph: AudioGraph, spec: NoiseSpec, scale = 1): void {
  const { context, noise } = graph;
  const start = context.currentTime;
  const duration = (spec.durationMs * scale) / 1000;

  const source = context.createBufferSource();
  source.buffer = noise;

  const filter = context.createBiquadFilter();
  filter.type = spec.filter;
  filter.frequency.value = spec.minHz + Math.random() * (spec.maxHz - spec.minHz);
  filter.Q.value = spec.q;

  source.connect(filter).connect(envelope(graph, start, spec.gain, duration));

  // Arabellek içinde rastgele bir yerden başla: art arda tıklar aynı
  // gürültü parçasını çalıp makineli tüfek gibi tekdüze duyulmasın.
  const lastOffset = noise.duration - duration - SOUND_TAIL_MS / 1000;
  source.start(start, Math.random() * lastOffset);
  source.stop(stopTime(start, duration));
}

function playTone(graph: AudioGraph, spec: ToneSpec, scale = 1): void {
  const start = graph.context.currentTime + (spec.delayMs ?? 0) / 1000;
  const duration = (spec.durationMs * scale) / 1000;

  const osc = graph.context.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(spec.hz, start);
  if (spec.toHz !== undefined) osc.frequency.exponentialRampToValueAtTime(spec.toHz, start + duration);

  osc.connect(envelope(graph, start, spec.gain, duration));
  osc.start(start);
  osc.stop(stopTime(start, duration));
}

/** Bir satır ödeme çizgisinden geçti. Sıklık sınırı machineSound.ts'te. */
export function playTick(): void {
  const graph = getRunningGraph();
  if (graph) playNoise(graph, TICK_SOUND);
}

/**
 * Dönüş başladı: kısa bir bırakma sesi. scale süreleri çarpar
 * (domain/spinTiming.ts soundScale): Kısa modda ses kısalır, tınısı aynı kalır.
 */
export function playSpin(scale = 1): void {
  const graph = getRunningGraph();
  if (graph) playNoise(graph, SPIN_SOUND, scale);
}

/** Bir makara durdu: boğuk temas ve altında düşen gövde; konu biraz daha tiz. scale: bkz. playSpin. */
export function playStop(reelIndex: 0 | 1, scale = 1): void {
  const graph = getRunningGraph();
  if (!graph) return;
  const { contact, body } = STOP_SOUND[reelIndex];
  playNoise(graph, contact, scale);
  playTone(graph, body, scale);
}

/** Gelen soru tekrar zamanı gelmiş bir soru: iki küçük zil. */
export function playDue(): void {
  const graph = getRunningGraph();
  if (!graph) return;
  for (const tone of DUE_SOUND) playTone(graph, tone);
}
