import type { CSSProperties, ReactNode } from "react";

import { QuestionCard } from "./QuestionCard";
import { ResultPanel } from "./result/ResultPanel";
import { exitStepOf } from "./stageExit";
import { useExitTransition } from "../hooks/useExitTransition";
import type { Review } from "../domain/drawTiers";
import { QUESTION_ENTER_MS, QUESTION_ENTER_OFFSET_PX } from "../domain/motion";
import type { SessionState } from "../domain/session";
import type { QuestionProgress, SelfRating } from "../domain/progress";
import type { Evaluation, Question } from "../domain/question";
import styles from "./Stage.module.css";

/* ------------------------------------------------------------------ */
/* Sahne — soru kartı ve sonuç ekranı aynı hücreyi paylaşır            */
/*                                                                     */
/* İki ekran üst üste değil yan yana render edilseydi, geçiş sırasında  */
/* çıkan içerik gireni aşağı iterdi. Aynı grid hücresinde durunca       */
/* çakışma düzeni bozmuyor.                                             */
/* ------------------------------------------------------------------ */

/**
 * Ekranda ne olduğunun anlık görüntüsü. Çıkış animasyonu sürerken eski
 * ekran bu nesneden çiziliyor: tur kapanınca state'teki soru null'a
 * dönüyor, sönmekte olan panelin gösterecek bir şeyi kalmıyordu.
 */
type StageItem =
  | { kind: "question"; question: Question; progress: QuestionProgress | null; review: Review | null }
  | {
      kind: "result";
      question: Question;
      evaluation: Evaluation | null;
      progress: QuestionProgress | null;
    };

function stageOf(state: SessionState): StageItem | null {
  if (!state.current) return null;
  if (state.phase === "answering") {
    return {
      kind: "question",
      question: state.current,
      progress: state.progress[state.current.id] ?? null,
      review: state.review,
    };
  }
  if (state.phase === "evaluated") {
    return {
      kind: "result",
      question: state.current,
      evaluation: state.evaluation,
      progress: state.progress[state.current.id] ?? null,
    };
  }
  return null;
}

/** Sahnenin kimliği: bu değişince geçiş başlar. */
function stageKey(stage: StageItem | null): string {
  return stage ? `${stage.kind}:${stage.question.id}` : "none";
}

const QUESTION_ENTER_VARS = {
  "--question-enter-ms": `${QUESTION_ENTER_MS}ms`,
  "--question-enter-offset": `${QUESTION_ENTER_OFFSET_PX}px`,
} as CSSProperties;

export type StageProps = {
  state: SessionState;
  /** false: soru kartı kaymadan, anında gelir (animasyon modu Kapalı). */
  animateQuestion: boolean;
  onSubmit: (answer: string) => void;
  onPass: () => void;
  onRate: (rating: SelfRating) => void;
  /** Son gönderilen cevap; sonuç ekranı "Kendi yapay zekâna sor"a koyar. */
  lastAnswer: string;
};

export function Stage({ state, animateQuestion, onSubmit, onPass, onRate, lastAnswer }: StageProps) {
  const stage = stageOf(state);
  const key = stageKey(stage);
  const exiting = useExitTransition(key, stage, (leaving) =>
    exitStepOf(leaving?.kind ?? null, state.phase),
  );

  function render(item: StageItem): ReactNode {
    if (item.kind === "question") {
      return (
        <div className={styles.narrow}>
          <QuestionCard
            question={item.question}
            progress={item.progress}
            review={item.review}
            onSubmit={onSubmit}
            onPass={onPass}
          />
        </div>
      );
    }
    return (
      <ResultPanel
        question={item.question}
        evaluation={item.evaluation}
        progress={item.progress}
        answer={lastAnswer}
        onRate={onRate}
      />
    );
  }

  return (
    <div className={styles.stage} style={QUESTION_ENTER_VARS}>
      {/* Çıkan katman önce yazılıyor: React key eşlemesi onu yerinde
          tutsun, sönerken içeriği (yazılmış cevap, yapılan seçim)
          sıfırlanmasın. Beklerken (hold) ekran hiç değişmemiş gibidir;
          inert olsaydı ekran okuyucu "Kaydedildi"yi duyurmazdı. */}
      {exiting?.value && (
        <div
          key={stageKey(exiting.value)}
          className={styles.stageLayer}
          data-state={exiting.step === "hold" ? "enter" : "exit"}
          inert={exiting.step === "fade"}
        >
          {render(exiting.value)}
        </div>
      )}

      {stage && (
        <div
          key={key}
          className={styles.stageLayer}
          data-state="enter"
          data-kind={stage.kind}
          data-animate={stage.kind !== "question" || animateQuestion}
        >
          {render(stage)}
        </div>
      )}
    </div>
  );
}
