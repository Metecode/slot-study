import { forwardRef, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";

import { reelBlurPx } from "../domain/reelMotion";
import { REEL_BLUR_ENABLED } from "../platform/reelBlur";
import styles from "./Drum.module.css";
import { buildStrip, CENTER, LEAD_ROWS, restingRows, stripTransform, VISIBLE_ROWS } from "./drumStrip";
import type { RestingRows } from "./drumStrip";
import { startReelSpin } from "./reelSpin";
import type { ReelSpin } from "./reelSpin";

/* ------------------------------------------------------------------ */
/* Tambur — dikey kayan şerit                                          */
/*                                                                     */
/* 3B prizma sürümü kaldırıldı: WebKit (iOS Safari ve iOS Chrome)      */
/* preserve-3d içeren pencereyi render etmiyor ve motoru güvenilir     */
/* biçimde ayırt etmenin yolu yok. İki kod yolu tutmak yerine tek yol: */
/* masaüstünde de aynı şerit çalışıyor, dolayısıyla masaüstünde test   */
/* edilen şey mobilde de aynı şey.                                     */
/*                                                                     */
/* Hareket requestAnimationFrame ile (reelSpin.ts); burası konumu      */
/* şeride yazar.                                                       */
/*                                                                     */
/* Üst ve alt satırın sönmesi makinenin maskesinden geliyor.            */
/* ------------------------------------------------------------------ */

export type DrumHandle = {
  /** Çalışan dönüşü sona atar; onSettle yine bir kez çağrılır. */
  finish(): void;
  /**
   * Duran şeridi yerinden `offsetPx` aşağı kaydırır. Sonraki dönüş bu
   * konumdan başlar. Donmuş tambur yerinde kalır.
   */
  drag(offsetPx: number): void;
};

export type DrumProps = {
  /**
   * Havuzdaki etiketler. Şerit bunlardan doldurulur. Yeni bir dizi
   * (kimlik değişimi) şeridi dönmeden yeniden kurar: filtre değişince
   * tambur yeni düzeni hemen göstersin. Machine diziyi yalnızca yeni
   * dönüşte ya da boştayken yeniden üretir; dönüş sırasında değişmez.
   */
  labels: string[];
  /** Duracağı etiketin labels içindeki indeksi. */
  targetIndex: number;
  /** Her artışında yeni bir dönüş tetiklenir. */
  spinKey: number;
  /**
   * Dönüş süresi. 0 ise tambur sonuca anında gelir ve hemen oturur
   * (Kapalı mod). Hareket azaltma tercihi burada okunmaz: etkin mod onu
   * zaten hesaba katıyor (domain/spinTiming.ts resolveAnimationMode).
   */
  durationMs: number;
  /** Görünen üç satırla hedef arasındaki dolgu satırı (bkz. drumStrip.ts). */
  fillRows: number;
  /**
   * Havuzda tek değer varsa o değer; yoksa null.
   * Doluyken tambur dönmez: dönüş, hepsi aynı yazan üç satırın kayması
   * olurdu. Pencere tek satıra iner — komşu satırlar boş bırakılmaz,
   * hiç çizilmez; boş iki satır "dolmayı bekleyen yer" gibi okunuyordu.
   * Oturma bildirimi de hiç gelmez: turu açma işini Machine gerçekten
   * dönen tambura veriyor.
   *
   * Etiket `labels` ile aynı düzenden gelir (domain/reels.ts): iki
   * tamburdan biri canlı filtreden, öteki eski şeritten okursa ödeme
   * çizgisinde var olmayan bir kategori–konu çifti oluşuyordu.
   */
  frozenLabel?: string | null;
  /** Makara duruyor: kazanan satır ana yazı renginde. Dönerken öbürleri gibi soluk. */
  stopped: boolean;
  onSettle?: () => void;
  /**
   * Dönüş sırasında ödeme çizgisindeki satır her değiştiğinde çağrılır
   * (ses tıkı için). Aralık sınırı ses modülünde (audio/machineSound.ts).
   */
  onRowPass?: () => void;
};

/** Dönüş başlarken ortada duran satır da vurgulu kalır; ilk karede sönmesin. */
function faceClass(index: number, winnerPos: number): string {
  if (index === winnerPos) return `${styles.face} ${styles.mid} ${styles.winner}`;
  if (index === LEAD_ROWS + CENTER) return `${styles.face} ${styles.mid}`;
  return styles.face;
}

export const Drum = forwardRef<DrumHandle, DrumProps>(function Drum(
  {
    labels,
    targetIndex,
    spinKey,
    durationMs,
    fillRows,
    frozenLabel = null,
    stopped,
    onSettle,
    onRowPass,
  },
  ref,
) {
  const frozen = frozenLabel !== null;
  const stripRef = useRef<HTMLDivElement>(null);
  const blurLayerRef = useRef<HTMLDivElement>(null);
  const blurRef = useRef<SVGFEGaussianBlurElement>(null);
  const blurId = useId();
  const spinRef = useRef<ReelSpin | null>(null);

  /** Şu an duran satırlar. Sonraki dönüş bunlardan başlar; ilk karede yazı değişmez. */
  const restingRef = useRef<RestingRows>([null, null, null, null]);
  /** Aşağı çekilen şeridin yerinden uzaklığı, satır cinsinden. */
  const draggedRowsRef = useRef(0);
  const lastSpunKeyRef = useRef<number | null>(null);

  const latest = useRef({ targetIndex, durationMs, fillRows, onSettle, onRowPass });
  latest.current = { targetIndex, durationMs, fillRows, onSettle, onRowPass };

  /**
   * Şerit spinKey ya da labels değişince yeniden kurulur. Dönüş bittikten
   * sonra yerinde bırakılır — sıfırlamak, kazananın bir kare boyunca
   * kaybolmasına yol açardı. fillRows bilerek bağımlılık değil: dönüş
   * sürerken mod değişirse şerit yeniden kurulup animasyon iptal
   * olur, tur hiç kapanmazdı.
   */
  const { items, winnerPos } = useMemo(
    () =>
      buildStrip(
        labels,
        latest.current.targetIndex,
        latest.current.fillRows,
        restingRef.current,
      ),
    // spinKey gövdede okunmuyor ama bilerek bağımlılık: aynı etiketlerle
    // gelen yeni dönüş de şeridi ekranda görünen satırlardan kurmalı.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spinKey, labels],
  );

  useImperativeHandle(
    ref,
    () => ({
      finish() {
        spinRef.current?.finish();
      },
      drag(offsetPx) {
        const strip = stripRef.current;
        if (frozen || !strip) return;
        const rowHeight = strip.offsetHeight / items.length;
        draggedRowsRef.current = rowHeight > 0 ? offsetPx / rowHeight : 0;
        strip.style.transform = stripTransform(winnerPos - CENTER - draggedRowsRef.current, items.length);
      },
    }),
    [frozen, items, winnerPos],
  );

  useLayoutEffect(() => {
    const draggedRows = draggedRowsRef.current;
    draggedRowsRef.current = 0;

    // Donmuş tamburun şeridi hiç kurulmuyor; yalnızca ortadaki etiket
    // güncel tutuluyor ki havuz büyüyüp dönüş geri geldiğinde ilk kare
    // ekrandaki yazıyı değiştirmesin.
    if (frozen) {
      // Kaydırma imperatif yazıldığı için React'in yönetiminde değil ve
      // aynı DOM düğümü yeniden kullanıldığında olduğu yerde kalıyor:
      // önceki dönüşten kalan öteleme temizlenmezse donmuş satır
      // pencerenin dışında duruyor.
      if (stripRef.current) stripRef.current.style.transform = "";
      restingRef.current = [null, null, frozenLabel, null];
      lastSpunKeyRef.current = spinKey;
      return;
    }

    const strip = stripRef.current;
    if (!strip) return;

    // Konum satır cinsinden; pikseli tarayıcı o anki satır yüksekliğiyle
    // çözer. Boyut değişince (döndürme, pencere) dönüş sırasında bile doğru.
    const total = items.length;
    const endRows = winnerPos - CENTER;
    const end = stripTransform(endRows, total);
    const isFirstMount = lastSpunKeyRef.current === null;
    const alreadySpun = lastSpunKeyRef.current === spinKey;
    lastSpunKeyRef.current = spinKey;

    // İlk bağlanışta dönüş yok: kazanan doğrudan ortada durur.
    // Aynı spinKey ile efekt tekrar çalışırsa (StrictMode, ya da boştayken
    // filtre değişip şerit yeniden kurulduysa) dönüş tekrarlanmaz.
    if (isFirstMount || alreadySpun) {
      strip.style.transform = end;
      restingRef.current = restingRows(items, winnerPos);
      return;
    }

    const blurLayer = REEL_BLUR_ENABLED ? blurLayerRef.current : null;
    const clearBlur = () => {
      if (blurLayer) blurLayer.style.filter = "";
    };

    const settle = () => {
      clearBlur();
      restingRef.current = restingRows(items, winnerPos);
      latest.current.onSettle?.();
    };

    if (latest.current.durationMs <= 0) {
      strip.style.transform = end;
      settle();
      return;
    }

    // Boyamadan önce başa alınır: ilk karede ekrandaki satırlar yerinde durur.
    // Şerit çekilip bırakıldıysa çekildiği yerde.
    const startRows = LEAD_ROWS - draggedRows;
    strip.style.transform = stripTransform(startRows, total);
    // Yalnızca bulanıklığın ölçüsü; konum ölçüme bağlı değil.
    const rowHeight = blurLayer ? blurLayer.offsetHeight / VISIBLE_ROWS : 0;
    if (blurLayer) blurLayer.style.filter = `url(#${blurId})`;
    const spin = startReelSpin({
      durationMs: latest.current.durationMs,
      startRows,
      endRows,
      onFrame: (rows, rowsPerMs) => {
        strip.style.transform = stripTransform(rows, total);
        const blur = reelBlurPx(rowsPerMs, rowHeight);
        blurRef.current?.setAttribute("stdDeviation", `0 ${blur.toFixed(2)}`);
      },
      onRowPass: () => latest.current.onRowPass?.(),
      onDone: settle,
    });
    spinRef.current = spin;

    return () => {
      spin.cancel();
      clearBlur();
      if (spinRef.current === spin) spinRef.current = null;
      // İptal edilse bile şerit hedefte kalsın, pencere boş görünmesin.
      strip.style.transform = end;
    };
  }, [spinKey, items, winnerPos, frozen, frozenLabel, blurId]);

  if (frozen) {
    return (
      <div className={styles.window} data-frozen="true" aria-hidden="true">
        <div ref={stripRef} className={styles.strip}>
          <div className={`${styles.face} ${styles.mid}`}>
            <span className={styles.label}>{frozenLabel}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.window} aria-hidden="true">
      {REEL_BLUR_ENABLED && (
        <svg className={styles.blurDefs} focusable="false">
          {/* Bölge dikeyde pencereden taşar: kenarda bulanıklık boşlukla karışıp kararmasın. */}
          <filter id={blurId} x="0" y="-20%" width="100%" height="140%" colorInterpolationFilters="sRGB">
            <feGaussianBlur ref={blurRef} stdDeviation="0 0" />
          </filter>
        </svg>
      )}
      {/* Filtre şeride değil bu katmana takılır: şerit pencerenin on katı boyunda olabiliyor. */}
      <div ref={blurLayerRef} className={styles.blurLayer}>
        <div
          ref={stripRef}
          className={styles.strip}
          data-stopped={stopped}
          data-animated={durationMs > 0}
        >
          {items.map((label, i) => (
            <div
              key={i}
              className={faceClass(i, winnerPos)}
            >
              <span className={styles.label}>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
