import { describe, expect, it } from "vitest";

import { FACES, WINNING_FACE } from "../domain/reels";
import { buildStrip, LEAD_ROWS, restingRows, stripTransform, VISIBLE_ROWS } from "./drumStrip";
import type { RestingRows } from "./drumStrip";

/**
 * Tarayıcının yaptığını taklit eder: translateY(%) şeridin kendi
 * yüksekliğine (satır sayısı × satır yüksekliği) göre piksele çözülür.
 */
function resolvePx(transform: string, totalRows: number, rowHeight: number): number {
  const match = /^translateY\((-?[\d.e-]+)%\)$/.exec(transform);
  if (!match) throw new Error(`beklenmeyen transform: ${transform}`);
  return (Number(match[1]) / 100) * totalRows * rowHeight;
}

/** Penceredeki üç satırdan ortadakine (indeks 1) denk gelen şerit satırı. */
function centerRowAt(transform: string, totalRows: number, rowHeight: number): number {
  const y = resolvePx(transform, totalRows, rowHeight);
  return 1 + Math.round(-y / rowHeight);
}

describe("stripTransform", () => {
  // Uzun bir şerit; ölçüler mod sürelerinden bağımsız.
  const TOTAL = 51;
  const WINNER = 49;
  const SHIFT = WINNER - 1;

  // 64: masaüstü --row, 56: dar ekran; 40 ve 72: başka bir ölçek gelirse.
  it.each([64, 56, 40, 72])("satır %i px iken kazanan ortada kalır", (row) => {
    expect(centerRowAt(stripTransform(SHIFT, TOTAL), TOTAL, row)).toBe(WINNER);
  });

  it("aynı transform satır yüksekliği değişince de kazananı gösterir", () => {
    // Hatanın kendisi: bir kez yazılan değer 1280 → 360 → 1280 boyunca kalıyor.
    const transform = stripTransform(SHIFT, TOTAL);
    for (const row of [64, 56, 64]) {
      const y = resolvePx(transform, TOTAL, row);
      // Kazananın üst kenarı pencerenin ikinci satırında, şerit pencereyi dolduruyor.
      expect(y + WINNER * row).toBeCloseTo(row, 6);
      expect(y + TOTAL * row).toBeGreaterThanOrEqual(3 * row);
    }
  });

  it("kesirli satır (taşma) satır yüksekliğiyle orantılı", () => {
    expect(resolvePx(stripTransform(SHIFT + 0.3, TOTAL), TOTAL, 56)).toBeCloseTo(-(SHIFT + 0.3) * 56, 6);
  });

  it("öteleme yoksa ya da şerit boşsa 0", () => {
    expect(stripTransform(0, TOTAL)).toBe("translateY(0%)");
    expect(stripTransform(5, 0)).toBe("translateY(0%)");
  });
});

describe("buildStrip", () => {
  const labels = Array.from({ length: FACES }, (_, i) => `y${i}`);
  const visible: RestingRows = ["yedek", "üst", "orta", "alt"];
  const fills = [0, 7, 10, 20, 27];

  it("[yedek, görünen 3, dolgu, komşu, hedef, komşu] uzunluğunda; hedef sondan ikinci", () => {
    for (const fill of fills) {
      const { items, winnerPos } = buildStrip(labels, WINNING_FACE, fill, visible);
      expect(items).toHaveLength(LEAD_ROWS + VISIBLE_ROWS + fill + 3);
      expect(winnerPos).toBe(items.length - 2);
    }
  });

  it("kazananı ve halkadaki komşularını duruş satırlarına koyar", () => {
    for (const fill of fills) {
      const { items, winnerPos } = buildStrip(labels, WINNING_FACE, fill, visible);
      expect(restingRows(items, winnerPos).slice(LEAD_ROWS)).toEqual([
        labels[WINNING_FACE - 1],
        labels[WINNING_FACE],
        labels[WINNING_FACE + 1],
      ]);
    }
  });

  it("dönüş duran satırlardan başlar; ilk karede yazı değişmez", () => {
    let rows = visible;
    for (const fill of [20, 7, 27]) {
      const { items, winnerPos } = buildStrip(labels, WINNING_FACE, fill, rows);
      expect(items.slice(0, LEAD_ROWS + VISIBLE_ROWS)).toEqual(rows);
      // Bir sonraki dönüş bu duruştan başlar.
      rows = restingRows(items, winnerPos);
    }
  });

  it("donmuş tamburdan çıkışta bilinmeyen komşular doldurulur, ortadaki kalır", () => {
    const repeats = labels.filter((frozen) => {
      const { items } = buildStrip(labels, WINNING_FACE, 7, [null, null, frozen, null]);
      const start = items.slice(0, LEAD_ROWS + VISIBLE_ROWS);
      return items[2] !== frozen || start.some((item, i) => i > 0 && item === start[i - 1]);
    });
    expect(repeats).toEqual([]);
  });

  it("art arda aynı etiket gelmez, dikişte de", () => {
    const repeats: string[] = [];
    for (const last of labels) {
      for (const fill of fills) {
        const { items } = buildStrip(labels, WINNING_FACE, fill, ["yedek", "üst", "orta", last]);
        items.forEach((item, i) => {
          if (i > 0 && item === items[i - 1]) repeats.push(`${last}/${fill}/${i}`);
        });
      }
    }
    expect(repeats).toEqual([]);
  });

  it("boş havuzda da çökmez", () => {
    expect(buildStrip([], 0, 7, [null, null, null, null]).items.every((item) => item === "")).toBe(true);
  });
});
