import { describe, expect, it } from "vitest";

import type { Question } from "./question";
import { ALL_CONCEPTS_COVERED_HINT, hintText } from "./questionHint";

function makeQuestion(hint?: string): Question {
  return {
    id: "sql-index",
    category: "sql",
    kind: "definition",
    topic: "Index",
    difficulty: 2,
    origin: { kind: "own" },
    prompt: "Index nedir ve ne zaman zarar verir?",
    modelAnswer: "Index okumayı hızlandırır, yazmayı yavaşlatır.",
    keyConcepts: [
      {
        id: "okuma",
        label: "Okuma hızı",
        aliases: ["okuma"],
        anchors: ["Index aramayı tam tarama yerine ağaç üzerinden yapar."],
      },
      {
        id: "yazma",
        label: "Yazma maliyeti",
        aliases: ["yazma"],
        anchors: ["Her INSERT ve UPDATE index'i de güncellemek zorundadır."],
      },
    ],
    ...(hint ? { hint } : {}),
  };
}

describe("hintText", () => {
  it("elle yazılmış ipucu varsa cevaptan bağımsız olarak onu döner", () => {
    const question = makeQuestion("Bir INSERT'in kaç yapıyı güncellediğini say.");

    expect(hintText(question, "")).toBe("Bir INSERT'in kaç yapıyı güncellediğini say.");
    expect(hintText(question, "okuma ve yazma")).toBe("Bir INSERT'in kaç yapıyı güncellediğini say.");
  });

  it("ipucu yoksa cevapta geçmeyen ilk kavramın etiketini döner", () => {
    expect(hintText(makeQuestion(), "")).toBe("Okuma hızı");
  });

  it("ipucu yoksa kullanıcı yazdıkça sıradaki eksik kavrama kayar", () => {
    expect(hintText(makeQuestion(), "Okumayı hızlandırır")).toBe("Yazma maliyeti");
  });

  it("ipucu yoksa ve bütün kavramlar geçiyorsa bunu söyler", () => {
    expect(hintText(makeQuestion(), "okuma hızlanır, yazma yavaşlar")).toBe(
      ALL_CONCEPTS_COVERED_HINT,
    );
  });
});
