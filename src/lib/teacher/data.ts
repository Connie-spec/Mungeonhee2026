// 교사 화면이 쓰는 읽기·쓰기. 모두 교사 권한의 트랜잭션(tx) 안에서 실행되어 접근 규칙을 따른다.
import type { Tx } from "../db/types";
import type { Scene } from "../scene";
import type { Example, Mark, Media, QuestionView, SelfCheck, StageState } from "../student/data";

export type { Example, Mark, Media };

export type Concept = {
  id: string;
  kind: "element" | "principle";
  name: string;
  description: string;
  example: string;
};

export type QuestionType = "photo" | "color";
export type Category = "art" | "daily";

export type BankQuestion = {
  id: string;
  no: number;
  type: QuestionType;
  category: Category | null;
  prompt: string;
  image_path: string | null;
  scene: Scene | null;
  media: Media | null;
  examples: Example[];
  ready: boolean;
  hidden: boolean;
  answer_count: number;
};

export type StudentRow = {
  id: string;
  student_no: string;
  name: string;
  character: "girl" | "boy" | null;
  answer_count: number;
  rounds_finished: number;
  last_at: string | null;
};

export type AnswerRow = {
  id: string;
  round_id: string;
  round_started: string;
  question_id: string;
  question_no: number | null;
  snapshot: QuestionView & { examples: Example[] };
  concept_ids: string[];
  marks: Mark[];
  stage_state: StageState | null;
  effect_text: string;
  self_check: SelfCheck | null;
  created_at: string;
};

/** 의상 색 문항의 처음 색 (인물 5명 모두 파랑) */
export const DEFAULT_SCENE = { colors: ["#2563eb", "#2563eb", "#2563eb", "#2563eb", "#2563eb"] };

export async function listConcepts(tx: Tx) {
  return tx.query<Concept>("select id, kind, name, description, example from concepts order by sort_order");
}

const QUESTION_SELECT = `
  select q.id, q.no, q.type, q.category, q.prompt, q.image_path, q.scene, q.media, q.examples, q.ready, q.hidden,
    (select count(*)::int from answers a where a.question_id = q.id) as answer_count
  from bank_questions q`;

export async function listBank(tx: Tx) {
  return tx.query<BankQuestion>(`${QUESTION_SELECT} order by q.no`);
}

export async function getQuestion(tx: Tx, id: string) {
  const [q] = await tx.query<BankQuestion>(`${QUESTION_SELECT} where q.id = $1`, [id]);
  return q ?? null;
}

/** 새 문항(작성 중). 사진·영상 문항은 대표 장면 사진과 자료(GIF·MP4)를 함께 넣을 수 있다 */
export async function createQuestion(
  tx: Tx,
  type: QuestionType,
  imagePath: string | null = null,
  media: Media | null = null,
) {
  const [r] = await tx.query<{ id: string }>(
    `insert into bank_questions (type, category, image_path, scene, media)
     values ($1, $2, $3, $4::text::jsonb, $5::text::jsonb) returning id`,
    [
      type,
      type === "photo" ? "art" : null,
      type === "photo" ? imagePath : null,
      type === "color" ? JSON.stringify(DEFAULT_SCENE) : null,
      type === "photo" && media ? JSON.stringify(media) : null,
    ],
  );
  return r.id;
}

export async function saveQuestion(
  tx: Tx,
  id: string,
  input: {
    category: Category | null;
    prompt: string;
    imagePath: string | null;
    scene: Scene | null;
    media?: Media | null;
    examples: Example[];
  },
) {
  await tx.query("select save_bank_question($1, $2, $3, $4, $5::text::jsonb, $6::text::jsonb, $7::text::jsonb)", [
    id,
    input.category,
    input.prompt,
    input.imagePath,
    input.scene ? JSON.stringify(input.scene) : null,
    JSON.stringify(input.examples),
    input.media ? JSON.stringify(input.media) : null,
  ]);
}

export async function setHidden(tx: Tx, id: string, hidden: boolean) {
  const rows = await tx.query("update bank_questions set hidden = $2, updated_at = now() where id = $1 returning id", [id, hidden]);
  if (rows.length === 0) throw new Error("question_not_found");
}

export async function deleteQuestion(tx: Tx, id: string) {
  await tx.query("select delete_bank_question($1)", [id]);
}

export async function listStudents(tx: Tx) {
  return tx.query<StudentRow>(`
    select s.id, s.student_no, s.name, s.character,
      (select count(*)::int from answers a where a.student_id = s.id) as answer_count,
      (select count(*)::int from rounds r where r.student_id = s.id and r.finished_at is not null) as rounds_finished,
      (select max(a.created_at)::text from answers a where a.student_id = s.id) as last_at
    from students s
    order by length(s.student_no), s.student_no, s.name`);
}

export async function getStudent(tx: Tx, id: string) {
  const [s] = await tx.query<StudentRow>(
    `select s.id, s.student_no, s.name, s.character,
       (select count(*)::int from answers a where a.student_id = s.id) as answer_count,
       (select count(*)::int from rounds r where r.student_id = s.id and r.finished_at is not null) as rounds_finished,
       (select max(a.created_at)::text from answers a where a.student_id = s.id) as last_at
     from students s where s.id = $1`,
    [id],
  );
  return s ?? null;
}

export async function listAnswers(tx: Tx, studentId: string) {
  return tx.query<AnswerRow>(
    `select a.id, a.round_id, r.created_at::text as round_started, a.question_id, q.no as question_no,
       a.snapshot, a.concept_ids, a.marks, a.stage_state, a.effect_text, a.self_check, a.created_at::text
     from answers a
     join rounds r on r.id = a.round_id
     left join bank_questions q on q.id = a.question_id
     where a.student_id = $1
     order by r.created_at desc, array_position(r.question_ids, a.question_id)`,
    [studentId],
  );
}
