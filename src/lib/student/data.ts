// 학생 화면이 쓰는 읽기·쓰기. 학생은 로그인 계정이 없으므로 anon 권한으로
// 학번 + 이름을 받는 student_* 함수만 부른다.
import type { Tx } from "../db/types";
import type { Scene, SceneColors } from "../scene";

export type Mark = { x: number; y: number };
export type SelfCheckValue = "yes" | "some" | "no";
export type SelfCheck = { concept: SelfCheckValue; marks: SelfCheckValue; effect: SelfCheckValue };

export type QuestionView = {
  type: "photo" | "color";
  category: "art" | "daily" | null;
  prompt: string;
  image_path: string | null;
  scene: Scene | null;
  /** 사진·영상 문항의 움직이는 자료. 없으면 그냥 사진 문항. 예전 답에는 칸이 없을 수 있다 */
  media?: Media | null;
};

/** 사진·영상 문항의 자료. 근거 표시는 늘 대표 장면(image_path) 위에 한다 */
export type Media =
  | { kind: "gif" | "mp4"; path: string }
  | { kind: "youtube"; id: string; start: number | null; end: number | null };

export type StageState = { final: SceneColors; candidates: SceneColors[] };

export type Example = { concept_ids: string[]; marks: Mark[]; explanation: string };

export type RoundItem = {
  question_id: string;
  position: number;
  /** 문항이 지워졌으면 null */
  question: QuestionView | null;
  answer: {
    concept_ids: string[];
    marks: Mark[];
    stage_state: StageState | null;
    effect_text: string;
    self_check: SelfCheck | null;
  } | null;
  examples: Example[];
};

export type StudentState = {
  student: { id: string; no: string; name: string; character: "girl" | "boy" | null };
  bank_size: number;
  answered_total: number;
  rounds_finished: number;
  round: { id: string; finished: boolean; items: RoundItem[] } | null;
};

export const ROUND_SIZE = 10;

/** 들어오기: 처음 쓰는 학번 + 이름이면 새로 등록한다 */
export async function enter(tx: Tx, no: string, name: string) {
  const [r] = await tx.query<{ s: StudentState }>("select student_enter($1, $2) as s", [no, name]);
  return r.s;
}

/** 기억해 둔 학번 + 이름으로 다시 불러오기 (등록하지 않음) */
export async function load(tx: Tx, no: string, name: string) {
  const [r] = await tx.query<{ s: StudentState }>("select student_state($1, $2) as s", [no, name]);
  return r.s;
}

export async function setCharacter(tx: Tx, no: string, name: string, character: "girl" | "boy") {
  await tx.query("select student_set_character($1, $2, $3)", [no, name, character]);
}

/** 새 판(무작위 10문항). 끝나지 않은 판이 있으면 그 판을 그대로 돌려준다 */
export async function startRound(tx: Tx, no: string, name: string) {
  const [r] = await tx.query<{ s: StudentState }>("select student_start_round($1, $2) as s", [no, name]);
  return r.s;
}

export async function submit(
  tx: Tx,
  no: string,
  name: string,
  input: {
    roundId: string;
    questionId: string;
    conceptIds: string[];
    marks: Mark[];
    stageState: StageState | null;
    effectText: string;
  },
) {
  const [r] = await tx.query<{ p: { already_submitted: boolean; finished: boolean } }>(
    "select student_submit($1, $2, $3, $4, $5::text[], $6::text::jsonb, $7::text::jsonb, $8) as p",
    [
      no,
      name,
      input.roundId,
      input.questionId,
      input.conceptIds,
      JSON.stringify(input.marks),
      input.stageState == null ? null : JSON.stringify(input.stageState),
      input.effectText,
    ],
  );
  return r.p;
}

export async function selfCheck(tx: Tx, no: string, name: string, roundId: string, questionId: string, v: SelfCheck) {
  await tx.query("select student_self_check($1, $2, $3, $4, $5, $6, $7)", [
    no,
    name,
    roundId,
    questionId,
    v.concept,
    v.marks,
    v.effect,
  ]);
}

/** 지금 판에서 아직 답하지 않은 첫 문항. 없으면 null */
export function nextItem(state: StudentState, exceptId?: string) {
  if (!state.round || state.round.finished) return null;
  return state.round.items.find((i) => !i.answer && i.question && i.question_id !== exceptId) ?? null;
}

export function roundProgress(state: StudentState) {
  const items = state.round?.items ?? [];
  return { done: items.filter((i) => i.answer).length, total: items.length };
}
