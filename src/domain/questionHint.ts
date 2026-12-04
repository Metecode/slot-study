import { evaluateLexical } from "./evaluate";
import type { Question } from "./question";

/* ------------------------------------------------------------------ */
/* İpucu — soru kartındaki "İpucu" düğmesinin göstereceği metin         */
/* ------------------------------------------------------------------ */

export const ALL_CONCEPTS_COVERED_HINT = "Aranan kavramların hepsi cevabında geçiyor.";

/**
 * Sorunun elle yazılmış ipucu varsa o, cevaptan bağımsız olarak her
 * zaman aynı metin. Yoksa eski davranış: cevapta henüz geçmeyen ilk
 * kavramın etiketi. Bu yol her çağrıda cevaba göre yeniden hesaplanır,
 * kullanıcı yazdıkça sıradaki eksik kavrama kayar.
 *
 * Elle yazılmış ipucu cevaba göre değişmez: kullanıcının ne yazdığını
 * varsaymadan yazıldı, ve kavram etiketi çoğu zaman cevabın kendisini
 * söylüyordu ("SUM OVER kullanımı", "Bağlantı tablosu").
 */
export function hintText(question: Question, answer: string): string {
  if (question.hint) return question.hint;

  const { missing } = evaluateLexical(question, answer);
  const nextMissing = question.keyConcepts.find((concept) => missing.includes(concept.id));
  return nextMissing ? nextMissing.label : ALL_CONCEPTS_COVERED_HINT;
}
