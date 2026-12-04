import { describe, expect, it } from "vitest";

import { normalizeTr } from "../domain/evaluate";
import { LOADED_QUESTIONS } from "./index";

/* ------------------------------------------------------------------ */
/* Elle yazılmış ipuçları — biçim kuralları                            */
/*                                                                     */
/* Şema uzunluğu denetliyor; burada şemanın söyleyemediği kurallar:     */
/* en fazla iki cümle, kod yok, ve ipucu bir kavram etiketini olduğu     */
/* gibi tekrar etmiyor (eski ipucu tam olarak bunu gösteriyordu, çoğu   */
/* zaman cevabın kendisiydi). Cevabı ele verip vermediği insan işi;      */
/* bu test yalnızca kaba sızıntıyı yakalar.                             */
/* ------------------------------------------------------------------ */

/** Cümle sonu: rakamdan sonra gelmeyen nokta, soru ya da ünlem işareti. "2. sayfa", "100.000" sayılmaz. */
const SENTENCE_END = /(?<!\d)[.?!](?=\s|$)/g;
const MAX_SENTENCES = 2;

/** Ters tırnak ya da çalıştırılabilir görünen bir SELECT ... FROM. */
const CODE_LIKE = /`|\bselect\b[\s\S]*\bfrom\b/i;

const withHints = LOADED_QUESTIONS.filter((question) => question.hint !== undefined);

describe("içerikteki ipuçları", () => {
  it("en az bir soruda ipucu var", () => {
    expect(withHints.length).toBeGreaterThan(0);
  });

  it("biçim kurallarına uyuyor", () => {
    const violations: string[] = [];

    for (const question of withHints) {
      const hint = question.hint ?? "";
      const sentences = hint.match(SENTENCE_END)?.length ?? 0;
      if (sentences > MAX_SENTENCES) {
        violations.push(`${question.id}: ${sentences} cümle`);
      }
      if (CODE_LIKE.test(hint)) {
        violations.push(`${question.id}: kod içeriyor`);
      }
      const normalizedHint = normalizeTr(hint);
      for (const concept of question.keyConcepts) {
        if (normalizedHint.includes(normalizeTr(concept.label))) {
          violations.push(`${question.id}: kavram etiketini aynen içeriyor (${concept.label})`);
        }
      }
    }

    // Döngülü testlerde tek expect (bkz. CLAUDE.md).
    expect(violations).toEqual([]);
  });
});
