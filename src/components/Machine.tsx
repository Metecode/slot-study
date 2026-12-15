import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { Drum } from "./Drum";
import type { DrumHandle } from "./Drum";
import { ARROW, SYMBOL_EDGE } from "./logoGeometry";
import { PaylineArrow } from "./PaylineArrow";
import { reelLabel } from "./reelLabel";
import { SkipLayer } from "./SkipLayer";
import { SpinControls } from "./SpinControls";
import { usePullToSpin } from "../hooks/usePullToSpin";
import { useSpaceToSpin } from "../hooks/useSpaceToSpin";
import { useSpinFeedback } from "../hooks/useSpinFeedback";
import { CATEGORY_LABELS } from "../content/labels";
import type { ReelIndex } from "../audio/machineSound";
import type { AnimationMode } from "../domain/progress";
import type { Category, Question } from "../domain/question";
import { pullOffsetPx, pullProgress } from "../domain/pull";
import { BAND_LOCK_MS } from "../domain/motion";
import { buildReelLayout, pairOf, restingPair, WINNING_FACE } from "../domain/reels";
import { spinPlanFor } from "../domain/spinTiming";
import type { ReelColumn, ReelLayout } from "../domain/reels";
import styles from "./Machine.module.css";

/* ------------------------------------------------------------------ */
/* Makine — iki tambur, ödeme çizgisi ve altındaki kontroller.         */
/* Reducer'a bağlanmaz: prop alır, olay yayar.                         */
/* ------------------------------------------------------------------ */

/**
 * Hiç kategori seçili değilken tamburda duran yer tutucu. Boş dize
 * bırakılınca yuva "yüklenmeyi bekliyor" gibi görünüyordu; çizgi,
 * gösterilecek bir şey olmadığını söylüyor. Çevir'in neden kapalı olduğunu
 * makinenin altındaki ipucu anlatıyor.
 */
const EMPTY_FACE = "—";

/**
 * Ödeme okunun boyu. Bant (üst ve alt kenarı çizili orta satır) logodaki
 * çerçeveye karşılık geliyor: ok satıra, logodaki ok çerçeveye ne oranla
 * duruyorsa öyle durur. Satır 64 px'te ~17×23 px, dar ekranda ~15×20 px.
 * Yuvaya konur: hem ok hem tamburun dış kenar boşluğu bunu okuyor.
 */
const BAY_VARS = {
  "--payline-arrow-h": `calc(var(--row) * ${ARROW.height / SYMBOL_EDGE})`,
  "--payline-arrow-w": `calc(var(--row) * ${ARROW.width / SYMBOL_EDGE})`,
  "--band-lock-ms": `${BAND_LOCK_MS}ms`,
} as CSSProperties;

export type MachineProps = {
  /** Çekilen soru; spinning'e girerken gelir. */
  question: Question | null;
  /** Son çekilen soru tekrar zamanı gelmiş bir soru; sonraki çekilişe kadar geçerli. */
  isReview: boolean;
  /** Tamburların etiket havuzunu türetmek için tüm içerik. */
  allQuestions: readonly Question[];
  /** Havuz yalnızca bu kategorilerdeki sorulardan kurulur. */
  activeCategories: Category[];
  /** Her artışında yeni bir dönüş tetiklenir. */
  spinKey: number;
  spinning: boolean;
  /** false ise Çevir devre dışı. */
  canSpin: boolean;
  /** Etkin animasyon modu (domain/spinTiming.ts). */
  animationMode: AnimationMode;
  /** Makine sesi açık mı; varsayılan açık, tercih settings'te. */
  soundEnabled: boolean;
  /** Makaranın altındaki hoparlör düğmesi; ayarlar anahtarı ayrı yoldan gelir. */
  onSoundChange: (enabled: boolean) => void;
  /** iOS sessiz anahtar ipucu: 0 hiç, her artış ipucunu yeniden gösterir. */
  soundHintKey: number;
  onSpin: () => void;
  onSettle: () => void;
};

/** Makaranın son duruşu: hangi dönüşte, dönerek mi (Kapalı modda bant yanıp dönmez). */
type ReelStop = { spinKey: number; animated: boolean };

/** Donmuş tamburun şeridi kurulmuyor; dizi kimliği sabit kalsın diye tek örnek. */
const NO_FACES: string[] = [];

/** Seçim sırası düzeni etkilemez; yalnızca hangi kategorilerin açık olduğu. */
function filterKeyOf(categories: readonly Category[]): string {
  return [...categories].sort().join("|");
}

/** Tamburun alacağı etiketler: dönüyorsa yüzler, donmuşsa tek etiket. */
type DrumLabels = { faces: string[]; frozen: string | null };

function drumLabels<T>(column: ReelColumn<T>, toLabel: (value: T) => string): DrumLabels {
  if (column.kind === "frozen") {
    return {
      faces: NO_FACES,
      frozen: column.value === null ? EMPTY_FACE : toLabel(column.value),
    };
  }
  return { faces: column.faces.map(toLabel), frozen: null };
}

type BuiltLayout = {
  spinKey: number;
  filterKey: string;
  layout: ReelLayout;
  /** Makaralar hâlâ son çekilen soruyu mu gösteriyor; filtre onu dışarıda bıraktıysa false. */
  showsDrawn: boolean;
  left: DrumLabels;
  right: DrumLabels;
};

function buildLayout(
  pool: readonly Question[],
  question: Question | null,
  previous: BuiltLayout | null,
  spinKey: number,
  filterKey: string,
): BuiltLayout {
  // Soru varsa tambur onu gösterir; yoksa ekrandaki çift havuzda kaldıysa o.
  const pair = question ? pairOf(question) : restingPair(pool, previous?.layout.pair ?? null);
  const layout = buildReelLayout(pool, pair, Math.random);
  return {
    spinKey,
    filterKey,
    layout,
    showsDrawn: question !== null || (previous?.showsDrawn === true && pair === previous.layout.pair),
    // Etiket metni tek yerden: "/" sonrasında satır kırılabilsin (reelLabel.ts).
    left: drumLabels(layout.category, (category) => reelLabel(CATEGORY_LABELS[category])),
    right: drumLabels(layout.topic, reelLabel),
  };
}

export function Machine({
  question,
  isReview,
  allQuestions,
  activeCategories,
  spinKey,
  spinning,
  canSpin,
  animationMode,
  soundEnabled,
  onSoundChange,
  soundHintKey,
  onSpin,
  onSettle,
}: MachineProps) {
  const feedback = useSpinFeedback(soundEnabled);

  /*
    Süreler ve geri bildirimler moddan ve çekişin oturumdaki sırasından
    (domain/spinTiming.ts). spinKey oturumda kaç dönüş başladığını sayıyor:
    tamburlar şu anki dönüşü (spinKey), başlangıç sesi ise bir sonrakini
    (spinKey + 1) oynatır. Kısa modda oturumun ilk çekişi tam.
  */
  const plan = spinPlanFor(animationMode, spinKey);
  const nextPlan = spinPlanFor(animationMode, spinKey + 1);
  // Dinleyen yoksa Drum şeridi hiç izlemiyor; ses kapalıyken kare başı iş yok.
  const onRowPass = feedback.rowPass(plan);

  const leftDrumRef = useRef<DrumHandle>(null);
  const rightDrumRef = useRef<DrumHandle>(null);
  const pullFillRef = useRef<HTMLSpanElement>(null);

  // Havuzlar içeriğe ve seçili kategorilere bağlı, dönüşe değil: spinKey
  // her arttığında yeniden hesaplanmaları gereksiz olurdu.
  const pool = useMemo(
    () => allQuestions.filter((q) => activeCategories.includes(q.category)),
    [allQuestions, activeCategories],
  );

  /*
    Tamburların her şeyi — yüzler, donmuş etiketler — tek düzenden gelir
    (domain/reels.ts). Düzen iki anda yeniden kurulur:
    - yeni dönüş (spinKey): kazanan çekilen soru;
    - dönmüyorken filtre değişimi: tambur filtre dışı bir şey göstermesin
      (cevap ekranındaki soru yine gösterilir, komşuları filtreden gelir);
    - tur kapandığında ekrandaki çift artık havuzda değilse.
    Dönüş sırasında hiç kurulmaz. SPIN ile spinKey ayrı render'larda
    geliyor (spinKey App'te efektle artıyor); arada kurulsaydı şerit
    kazanana animasyonsuz atlar, sonra kendinden kendine dönerdi.
    Önceki düzenin çiftine ihtiyaç olduğu için türetilmiş durum
    render sırasında güncelleniyor (React'in önerdiği kalıp).
  */
  const filterKey = filterKeyOf(activeCategories);
  const [built, setBuilt] = useState(() =>
    buildLayout(pool, question, null, spinKey, filterKey),
  );
  let current = built;
  const spinChanged = built.spinKey !== spinKey;
  const filterChanged = built.filterKey !== filterKey && !spinning;
  // Cevap ekranında filtre soruyu dışarıda bıraktıysa tur kapanınca
  // tambur o soruda kalmasın. Çift havuzdaysa dokunulmaz: yeniden
  // kurulsa komşu satırlar boşuna değişirdi.
  const pairLeftPool =
    !spinning &&
    question === null &&
    restingPair(pool, built.layout.pair) !== built.layout.pair;
  if (spinChanged || filterChanged || pairLeftPool) {
    current = buildLayout(pool, question, built, spinKey, filterKey);
    setBuilt(current);
  }

  const leftFaces = current.left.faces;
  const rightFaces = current.right.faces;
  const frozenLeft = current.left.frozen;
  const frozenRight = current.right.frozen;
  const leftFrozen = frozenLeft !== null;
  const rightFrozen = frozenRight !== null;

  /*
    Turu, gerçekten dönen tamburların sonuncusu açar: sağ tambur ikinci
    durduğu için normalde o. Sağ donmuşsa sıra sola geçer; ikisi de
    donmuşsa ortada bekletecek bir animasyon yoktur, aşağıdaki efekt
    turu doğrudan açar.
  */
  const settleOwner = !rightFrozen ? "right" : !leftFrozen ? "left" : "none";

  /** Makaralar durdu: tur açılır, gelen soru tekrarsa duyurulur. */
  function openTurn() {
    if (isReview) feedback.reviewArrived();
    onSettle();
  }

  // openTurn her render'da yeni bir kapanış, efekt de her render'da
  // çalışıyor; hangi dönüşün açıldığı ayrıca tutuluyor ki tur başına
  // bir kez bildirilsin.
  const openedKeyRef = useRef<number | null>(null);

  useEffect(() => {
    if (settleOwner !== "none" || !spinning) return;
    if (openedKeyRef.current === spinKey) return;
    openedKeyRef.current = spinKey;
    openTurn();
  });

  const [stops, setStops] = useState<readonly [ReelStop, ReelStop]>(() => [
    { spinKey, animated: false },
    { spinKey, animated: false },
  ]);

  /** Dönen bir makara durdu. Donmuş makara dönmediği için buraya hiç gelmez. */
  function handleReelStop(reelIndex: ReelIndex) {
    const stop: ReelStop = { spinKey, animated: plan.reelsAnimated };
    setStops(([left, right]) => (reelIndex === 0 ? [stop, right] : [left, stop]));
    feedback.reelStopped(plan, reelIndex);
    if (settleOwner === (reelIndex === 0 ? "left" : "right")) openTurn();
  }

  const isStopped = (reelIndex: ReelIndex) => !spinning || stops[reelIndex].spinKey === spinKey;
  const isLocking = (reelIndex: ReelIndex) => stops[reelIndex].spinKey === spinKey && stops[reelIndex].animated;

  /** Çekme göstergesi; her karede değiştiği için React dışında yazılır. */
  function showPull(distance: number) {
    if (pullFillRef.current) pullFillRef.current.style.transform = `scaleX(${pullProgress(distance)})`;
  }

  const pullable = canSpin && !spinning;
  const pull = usePullToSpin({
    enabled: pullable,
    animated: nextPlan.reelsAnimated,
    onPull(distance) {
      leftDrumRef.current?.drag(pullOffsetPx(distance));
      rightDrumRef.current?.drag(pullOffsetPx(distance));
      showPull(distance);
    },
    onSpin: startSpin,
  });

  /*
    Kullanıcı hareketinin (tıklama, bırakma) içinde, beklemeden: ses
    context'i ancak orada açılabiliyor. Şerit çekilmişse geri götürülmez,
    dönüş bulunduğu yerden başlar.
  */
  function startSpin() {
    pull.stop();
    showPull(0);
    feedback.unlock();
    feedback.spinStarted(nextPlan);
    onSpin();
  }

  // Yalnızca başlangıç ekranında (soru yokken); sebebi useSpaceToSpin'de.
  useSpaceToSpin(pullable && question === null, startSpin);

  /** Çalışan dönüşü sona atar; tamburlar yine birer kez oturur, sonuç aynı. */
  function finishSpin() {
    leftDrumRef.current?.finish();
    rightDrumRef.current?.finish();
  }

  /*
    Animasyonu atlamanın klavye yolu. Dokunma ve fare için ekranı kaplayan
    katman var (SkipLayer); Çevir dönüş boyunca disabled olduğu için odak
    gövdeye düşüyor ve klavyedeki kullanıcının atlayacak bir hedefi
    kalmıyordu. Dinleyici yalnızca dönüş sürerken bağlanır.
  */
  useEffect(() => {
    if (!spinning) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      leftDrumRef.current?.finish();
      rightDrumRef.current?.finish();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [spinning]);

  // İki tambur da donmuşsa yuva tek satır yüksekliğinde kalır; ödeme
  // çizgisi sabit yerinden bu satıra çekilmeli.
  const bayRows = leftFrozen && rightFrozen ? "1" : "3";

  // Havuz boşken ödeme çizgisi hiçbir şeyi işaretlemiyor; accent bütçesi
  // de boşa gitmesin diye o durumda hiç görünmez.
  const paylineVisible = pool.length > 0;
  const paylineSettled = !spinning && paylineVisible;
  const showsReview = isReview && paylineSettled && current.showsDrawn;

  return (
    <div className={styles.root}>
      {/* Dönüş sürerken ekrana dokunmak atlar; Kapalı modda dönüş zaten anında. */}
      {spinning && plan.reelsAnimated && <SkipLayer onSkip={finishSpin} />}
      {/* Hangi tamburun ne gösterdiği belirsizdi; iki sütuna eşlenen etiket. */}
      <div className={styles.reelLabels} aria-hidden="true">
        <span className={styles.reelLabel}>KATEGORİ</span>
        <span className={styles.reelLabel}>KONU</span>
      </div>

      {/*
        Çekme klavyeden yok; aynı işi Çevir düğmesi yapıyor. touchend ek
        güvence: eski iOS WebKit pointerup'ı her zaman kullanıcı hareketi
        saymıyor; kilidi iki kez açmak zararsız.
      */}
      <div
        className={styles.bay}
        style={BAY_VARS}
        data-rows={bayRows}
        data-pullable={pullable}
        {...pull.handlers}
        onTouchEnd={pullable ? feedback.unlock : undefined}
      >
        <div className={`${styles.drumSlot} ${styles.drumSlotLeft}`}>
          <Drum
            ref={leftDrumRef}
            labels={leftFaces}
            targetIndex={WINNING_FACE}
            spinKey={spinKey}
            durationMs={plan.left.durationMs}
            fillRows={plan.left.fillRows}
            frozenLabel={frozenLeft}
            onRowPass={onRowPass}
            stopped={isStopped(0)}
            onSettle={() => handleReelStop(0)}
          />
        </div>
        <div className={`${styles.drumSlot} ${styles.drumSlotRight}`}>
          <Drum
            ref={rightDrumRef}
            labels={rightFaces}
            targetIndex={WINNING_FACE}
            spinKey={spinKey}
            durationMs={plan.right.durationMs}
            fillRows={plan.right.fillRows}
            frozenLabel={frozenRight}
            onRowPass={onRowPass}
            stopped={isStopped(1)}
            onSettle={() => handleReelStop(1)}
          />
        </div>

        {/*
          Bant dönerken de görünür, her makaranın kendi yarısı var. Oklar
          yalnızca duruşta, CSS geçişiyle dışarıdan içeri kayar.
        */}
        <div
          className={styles.payline}
          data-visible={paylineVisible}
          data-settled={paylineSettled}
          data-review={showsReview}
          aria-hidden="true"
        >
          <span className={`${styles.band} ${styles.bandLeft}`} data-locking={isLocking(0)} />
          <span className={`${styles.band} ${styles.bandRight}`} data-locking={isLocking(1)} />
          <PaylineArrow
            side="left"
            className={`${styles.paylineArrow} ${styles.paylineArrowLeft}`}
          />
          <PaylineArrow
            side="right"
            className={`${styles.paylineArrow} ${styles.paylineArrowRight}`}
          />
        </div>
      </div>

      <SpinControls
        spinning={spinning}
        canSpin={canSpin}
        primary={question === null}
        pullArmed={pull.armed}
        pullFillRef={pullFillRef}
        soundEnabled={soundEnabled}
        onSoundChange={onSoundChange}
        soundHintKey={soundHintKey}
        onSpin={startSpin}
      />
    </div>
  );
}
