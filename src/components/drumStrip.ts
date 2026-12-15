/* ------------------------------------------------------------------ */
/* Tambur şeridi — kurulumu ve ötelemesi, saf hesap                     */
/*                                                                     */
/* Öteleme piksel değil, şeridin kendi boyuna göre yüzde: translateY(%) */
/* öğenin kendi yüksekliğine göre çözülür. Satır yüksekliği değişince   */
/* (dar ekranda --row 64 → 56) konum kendiliğinden ölçeklenir.          */
/* Piksel yazıldığında 1280 → 360 geçişinde 48 satırlık öteleme 3072 px */
/* kalıyor, 51 satırlık şerit 2856 px'e iniyordu: şeridin tamamı        */
/* pencerenin üstünde kalıp makara boş görünüyordu.                     */
/* ------------------------------------------------------------------ */

/**
 * Şeridi `rows` satır yukarı kaydıran transform. Kesirli satır da olur
 * (dönüş sonundaki taşma). Şeridin bütün satırları aynı yükseklikte
 * olmalı; `totalRows` şeritteki satır sayısı.
 */
export function stripTransform(rows: number, totalRows: number): string {
  if (!(totalRows > 0) || rows === 0) return "translateY(0%)";
  return `translateY(${(-rows / totalRows) * 100}%)`;
}

/**
 * Şeritte ortaya gelen yüzün indeksi. Pencere üç satır gösterir;
 * 0 üstte, 1 ortada, 2 altta. Şerit hiç kaydırılmadığında ortada
 * duran yüz budur.
 */
export const CENTER = 1;

/** Pencerede aynı anda görünen satır sayısı. */
export const VISIBLE_ROWS = 3;

/**
 * Şeridin başında, pencerenin üstünde duran yedek satır. Makara aşağı
 * çekilince üstten o görünür; dönüş çekilmiş yerden başladığında da
 * boşluk açılmaz. Çekme bir satırdan kısa (domain/motion.ts PULL_MAX_PX).
 */
export const LEAD_ROWS = 1;

type Row = string | null;

/**
 * Duruştaki dört satır: yedek satır ve pencerede görünen üçü. Bilinmeyen
 * satır null (ilk açılış, donmuş tambur).
 */
export type RestingRows = readonly [Row, Row, Row, Row];

/** Ortada `center` satırı dururken yedek satır ve görünen üç satır. */
export function restingRows(items: readonly string[], center: number): RestingRows {
  return [
    items[center - 2] ?? null,
    items[center - 1] ?? null,
    items[center] ?? null,
    items[center + 1] ?? null,
  ];
}

/**
 * Pencerede aynı anda görünen üç satırdan ortadaki ile komşularının aynı
 * olmasını engeller. Havuzda başka bir değer yoksa dokunmaz.
 */
function separateNeighbors(
  items: string[],
  center: number,
  pool: readonly string[],
): void {
  const label = items[center];
  const other = pool.find((value) => value !== label);
  if (other === undefined) return;

  for (const index of [center - 1, center + 1]) {
    if (index >= 0 && index < items.length && items[index] === label) {
      items[index] = other;
    }
  }
}

/**
 * Şeridi kurar: [yedek, görünen 3 satır, dolgu, komşu, hedef, komşu].
 *
 * İlk dört satır o an duranlar: şerit LEAD_ROWS ötelemeyle başlar ve
 * dönüşün ilk karesi ekrandakiyle aynıdır. Bilinmeyenler halkadan gelir.
 *
 * Gerisi yüz halkasından, hedefe hizalı sarılır: hedefin üstünde ve
 * altında halkadaki komşuları (labels[targetIndex ± 1]) durur. Machine
 * o iki yüzü bilerek seçiyor (kazananın kategorisinin konuları); halka
 * başka bir noktadan sarılsaydı duruşta rastgele iki yüz görünürdü.
 *
 * Komşular yine de ayrıştırılıyor: tek ya da iki değerli havuzda halka
 * tekrarsız kurulamayabilir, dikişte de aynı etiket üst üste gelebilir.
 */
export function buildStrip(
  labels: readonly string[],
  targetIndex: number,
  fillRows: number,
  resting: RestingRows,
): { items: string[]; winnerPos: number } {
  const pool = labels.length > 0 ? labels : [""];
  const winnerPos = LEAD_ROWS + VISIBLE_ROWS + Math.max(0, fillRows) + 1;
  const shift = targetIndex - winnerPos;

  const items = Array.from({ length: winnerPos + 2 }, (_, i) => {
    const index = (((i + shift) % pool.length) + pool.length) % pool.length;
    return resting[i] ?? pool[index] ?? "";
  });

  // Yalnızca bilinmeyen satırlar değişebilir; ekrandakine dokunulmaz.
  // Ortadan dışa: her satır, ortaya yakın komşusundan farklı olsun.
  const center = LEAD_ROWS + CENTER;
  for (const [index, inner] of [[center - 1, center], [center + 1, center], [center - 2, center - 1]]) {
    if (resting[index] === null && items[index] === items[inner]) {
      items[index] = pool.find((value) => value !== items[inner]) ?? items[inner];
    }
  }

  // Görünen son satırla dolgunun ilk satırı arasındaki dikiş.
  const seam = LEAD_ROWS + VISIBLE_ROWS;
  if (items[seam] === items[seam - 1]) {
    items[seam] =
      pool.find((value) => value !== items[seam - 1] && value !== items[seam + 1]) ?? items[seam];
  }

  separateNeighbors(items, winnerPos, pool);

  return { items, winnerPos };
}
