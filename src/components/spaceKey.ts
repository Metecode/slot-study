/** Boşluk tuşuna kendi anlamını veren öğeler: yazı alanı, düğme, bağlantı, menü, diyalog. */
const OWN_SPACE =
  "a[href], button, input, textarea, select, summary, dialog, [contenteditable], [role='menu'], [role='radio'], [role='switch']";

type SpaceEvent = Pick<
  KeyboardEvent,
  "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented"
> & { target: EventTarget | null };

/**
 * Sayfadaki Boşluk basışı makineye mi ait. Odaktaki bir öğe tuşu kendisi
 * kullanıyorsa ona karışılmaz: odak Çevir'deyse düğme zaten çevirir,
 * ikinci kez çevrilmez.
 */
export function isFreeSpacePress(event: SpaceEvent): boolean {
  if (event.code !== "Space" || event.defaultPrevented) return false;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false;
  const target = event.target as Partial<Element> | null;
  return !target?.closest?.(OWN_SPACE);
}
