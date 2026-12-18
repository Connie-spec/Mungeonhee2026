// 학생 화면이 쓰는 읽기·쓰기. 학생은 로그인 계정이 없으므로 anon 권한으로
// 수업 코드 + 식별값을 받는 student_* 함수만 부른다.
import type { Tx } from "../db/types";
import type { SlotType } from "../labels";

export type Mark = { x: number; y: number; panel?: "before" | "after" };
export type SelfCheckValue = "yes" | "some" | "no";
export type SelfCheck = { concept: SelfCheckValue; marks: SelfCheckValue; effect: SelfCheckValue };

export type Progress = { required_total: number; required_done: number; completed: boolean };

export type StudentQuestion = {
  id: string;
  lesson: 1 | 2;
  kind: "required" | "challenge";
  slot_type: SlotType;
  version: { id: string; prompt: string; image_path: string | null; category: string | null; stage_scene: unknown };
  submission: {
    concept_ids: string[];
    marks: Mark[];
    stage_state: unknown;
    effect_text: string;
    self_check: SelfCheck | null;
  } | null;
  examples: Array<{ concept_ids: string[]; marks: Mark[]; explanation: string }>;
};

export type StudentState = {
  class: { id: string; title: string };
  student: { id: string; key: string; character: "girl" | "boy" | null };
  progress: Progress;
  questions: StudentQuestion[];
};

export async function enter(tx: Tx, code: string, key: string) {
  const [r] = await tx.query<{ s: StudentState }>("select student_enter($1, $2) as s", [code, key]);
  return r.s;
}

/** 처음 들어올 때: 공개된 수업이면 학번을 자동으로 등록하고 들어간다 */
export async function join(tx: Tx, code: string, key: string) {
  const [r] = await tx.query<{ s: StudentState }>("select student_join($1, $2) as s", [code, key]);
  return r.s;
}

export async function setCharacter(tx: Tx, code: string, key: string, character: "girl" | "boy") {
  await tx.query("select student_set_character($1, $2, $3)", [code, key, character]);
}

export async function submit(
  tx: Tx,
  code: string,
  key: string,
  input: {
    questionId: string;
    versionId: string;
    conceptIds: string[];
    marks: Mark[];
    stageState: unknown;
    effectText: string;
  },
) {
  const [r] = await tx.query<{ p: Progress & { already_submitted: boolean } }>(
    "select student_submit($1, $2, $3, $4, $5::text[], $6::jsonb, $7::jsonb, $8) as p",
    [
      code,
      key,
      input.questionId,
      input.versionId,
      input.conceptIds,
      JSON.stringify(input.marks),
      input.stageState == null ? null : JSON.stringify(input.stageState),
      input.effectText,
    ],
  );
  return r.p;
}

export async function selfCheck(tx: Tx, code: string, key: string, questionId: string, v: SelfCheck) {
  await tx.query("select student_self_check($1, $2, $3, $4, $5, $6)", [code, key, questionId, v.concept, v.marks, v.effect]);
}

/** 다음에 풀 문항: 아직 내지 않은 첫 필수 문항. 모두 냈으면 null */
export function nextRequired(state: StudentState, exceptId?: string) {
  return state.questions.find((q) => q.kind === "required" && !q.submission && q.id !== exceptId) ?? null;
}
