// 교사 화면이 쓰는 읽기·쓰기. 모두 교사 권한의 트랜잭션(tx) 안에서 실행되어 접근 규칙을 따른다.
import type { Tx } from "../db/types";
import type { PublishIssue, SlotType } from "../labels";

export type Mark = { x: number; y: number; panel?: "before" | "after" };
export type Example = { concept_ids: string[]; marks: Mark[]; explanation: string };

export type Concept = {
  id: string;
  kind: "element" | "principle";
  name: string;
  description: string;
  example: string;
};

export type ClassSummary = {
  id: string;
  title: string;
  code: string;
  status: "draft" | "published";
  required_total: number;
  required_saved: number;
  student_count: number;
};

export type Slot = {
  id: string;
  class_id: string;
  lesson: 1 | 2;
  kind: "required" | "challenge";
  slot_type: SlotType;
  no: number;
  prompt: string | null;
  image_path: string | null;
  example_count: number;
  submission_count: number;
};

export type SlotDetail = Slot & { examples: Example[] };

export type StudentRow = {
  id: string;
  student_key: string;
  character: "girl" | "boy" | null;
  submitted: number;
};

export async function listConcepts(tx: Tx) {
  return tx.query<Concept>("select id, kind, name, description, example from concepts order by sort_order");
}

export async function listClasses(tx: Tx) {
  return tx.query<ClassSummary>(`
    select c.id, c.title, c.code, c.status,
      (select count(*)::int from questions q where q.class_id = c.id and q.kind = 'required') as required_total,
      (select count(*)::int from questions q where q.class_id = c.id and q.kind = 'required'
         and q.current_version_id is not null) as required_saved,
      (select count(*)::int from students s where s.class_id = c.id) as student_count
    from classes c
    order by c.created_at desc`);
}

export async function getClass(tx: Tx, classId: string) {
  const rows = await tx.query<ClassSummary>(
    `select c.id, c.title, c.code, c.status,
       (select count(*)::int from questions q where q.class_id = c.id and q.kind = 'required') as required_total,
       (select count(*)::int from questions q where q.class_id = c.id and q.kind = 'required'
          and q.current_version_id is not null) as required_saved,
       (select count(*)::int from students s where s.class_id = c.id) as student_count
     from classes c where c.id = $1`,
    [classId],
  );
  return rows[0] ?? null;
}

const SLOT_SELECT = `
  select q.id, q.class_id, q.lesson, q.kind, q.slot_type,
    row_number() over (partition by q.class_id, q.kind, q.lesson order by q.sort_order, q.created_at)::int as no,
    v.prompt, v.image_path,
    (select count(*)::int from example_answers e where e.question_version_id = v.id) as example_count,
    (select count(*)::int from submissions s where s.question_id = q.id) as submission_count
  from questions q
  left join question_versions v on v.id = q.current_version_id`;

export async function listSlots(tx: Tx, classId: string) {
  return tx.query<Slot>(
    `${SLOT_SELECT} where q.class_id = $1
     order by (q.kind = 'challenge'), q.lesson, q.sort_order, q.created_at`,
    [classId],
  );
}

export async function getSlot(tx: Tx, questionId: string): Promise<SlotDetail | null> {
  const [slot] = await tx.query<Slot>(
    `select * from (${SLOT_SELECT}
       where q.class_id = (select class_id from questions where id = $1)) x
     where x.id = $1`,
    [questionId],
  );
  if (!slot) return null;
  const examples = await tx.query<Example>(
    `select e.concept_ids, e.marks, e.explanation
     from example_answers e join questions q on q.current_version_id = e.question_version_id
     where q.id = $1 order by e.sort_order`,
    [questionId],
  );
  return { ...slot, examples };
}

export async function createClass(tx: Tx, title: string) {
  const [r] = await tx.query<{ id: string }>("select create_class($1) as id", [title]);
  return r.id;
}

export async function addSlot(tx: Tx, classId: string, lesson: 1 | 2, kind: Slot["kind"], slotType: SlotType) {
  const [r] = await tx.query<{ id: string }>(
    `insert into questions (class_id, lesson, kind, slot_type, sort_order)
     values ($1, $2, $3, $4,
       coalesce((select max(sort_order) + 1 from questions where class_id = $1 and lesson = $2 and kind = $3), 1))
     returning id`,
    [classId, lesson, kind, slotType],
  );
  return r.id;
}

export async function deleteSlot(tx: Tx, questionId: string) {
  await tx.query("delete from questions where id = $1", [questionId]);
}

export async function moveSlot(tx: Tx, questionId: string, direction: -1 | 1) {
  await tx.query("select move_question($1, $2)", [questionId, direction]);
}

export async function saveQuestion(
  tx: Tx,
  questionId: string,
  input: { slotType: SlotType; prompt: string; imagePath: string | null; examples: Example[] },
) {
  const [r] = await tx.query<{ id: string }>("select save_question($1, $2, $3, $4, $5::jsonb) as id", [
    questionId,
    input.slotType,
    input.prompt,
    input.imagePath,
    JSON.stringify(input.examples),
  ]);
  return r.id;
}

export async function listStudents(tx: Tx, classId: string) {
  return tx.query<StudentRow>(
    `select s.id, s.student_key, s.character,
       (select count(*)::int from submissions x where x.student_id = s.id) as submitted
     from students s where s.class_id = $1
     order by length(s.student_key), s.student_key`,
    [classId],
  );
}

export async function addStudents(tx: Tx, classId: string, keys: string[]) {
  const [r] = await tx.query<{ n: number }>("select add_students($1, $2::text[]) as n", [classId, keys]);
  return r.n;
}

export async function deleteStudent(tx: Tx, studentId: string) {
  await tx.query("delete from students where id = $1", [studentId]);
}

export async function publishIssues(tx: Tx, classId: string) {
  const [r] = await tx.query<{ issues: PublishIssue[] }>("select class_publish_issues($1) as issues", [classId]);
  return r.issues;
}

export async function publishClass(tx: Tx, classId: string) {
  await tx.query("select publish_class($1)", [classId]);
}

export async function unpublishClass(tx: Tx, classId: string) {
  await tx.query("select unpublish_class($1)", [classId]);
}
