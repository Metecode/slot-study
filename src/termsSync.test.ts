import { describe, expect, it } from "vitest";

import termsMarkdown from "../docs/kullanim-kosullari.md?raw";
import termsEnHtml from "../terms/en/index.html?raw";
import termsTrHtml from "../terms/index.html?raw";

/* ------------------------------------------------------------------ */
/* Kullanım koşulları — markdown kaynağı ile HTML sayfaları aynı mı    */
/* ------------------------------------------------------------------ */

/*
  Gizlilik politikasının testinden (privacyPolicySync.test.ts) farkı: burada
  iskelet değil, metnin tamamı ve bağlantı adresleri karşılaştırılır.
  Kullanıcı bu metni kabul ediyor; iki kopya tek kelimede bile ayrışmasın.
*/

type Page = { text: string; links: string[] };

/** Markdown'ın iki dili "---" ile bölünmüş: önce Türkçe, sonra İngilizce. */
const [tr, en] = termsMarkdown.replace(/<!--[\s\S]*?-->/, "").split(/\r?\n---\r?\n/);

const collapse = (text: string) => text.replace(/\s+/g, " ").trim();

function markdownPage(part: string): Page {
  const links = [...part.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]);
  const text = part
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/^(#+|-) /gm, "");
  return { text: collapse(text), links };
}

/** Yalnızca <main>; sayfalarda HTML varlığı kullanılmıyor. */
function htmlPage(html: string): Page {
  const main = /<main[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? "";
  const links = [...main.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  return { text: collapse(main.replace(/<[^>]+>/g, "")), links };
}

describe.each([
  { name: "Türkçe (/terms)", html: termsTrHtml, source: tr, date: /Yürürlük tarihi: \d{1,2} \S+ \d{4}/ },
  { name: "İngilizce (/terms/en)", html: termsEnHtml, source: en, date: /Effective date: \d{1,2} \S+ \d{4}/ },
])("$name", ({ html, source, date }) => {
  it("metin ve bağlantılar markdown'la aynı", () => {
    const expected = markdownPage(source);
    // Ayrıştırma bozulursa iki taraf da boş çıkıp "eşit" görünmesin.
    expect(expected.text).toMatch(date);
    expect(htmlPage(html)).toEqual(expected);
  });
});
