import { beforeEach, describe, expect, it } from "vitest";
import { createDb, errorOf, type Db } from "./harness";

const TEACHER_A = "00000000-0000-0000-0000-00000000000a";
const TEACHER_B = "00000000-0000-0000-0000-00000000000b";

type Q = { id: string; versionId: string; lesson: 1 | 2; kind: "required" | "challenge" };

// 교사 A가 기본 수업(1차시 4 + 2차시 4 + 도전 2)을 만들고 공개한다.
async function buildClass(db: Db, owner: string, { publish = true } = {}) {
  await db.asTeacher(owner);
  const [cls] = await db.rows<{ id: string; code: string }>(
    "insert into classes (title) values ('1학년 3반 조형 수업') returning id, code",
  );

  const specs: Array<Omit<Q, "id" | "versionId"> & { content: Record<string, unknown> }> = [
    { lesson: 1, kind: "required", content: { category: "art", image_path: `${owner}/a1.jpg` } },
    { lesson: 1, kind: "required", content: { category: "art", image_path: `${owner}/a2.jpg` } },
    { lesson: 1, kind: "required", content: { category: "daily", image_path: `${owner}/d1.jpg` } },
    { lesson: 1, kind: "required", content: { category: "daily", image_path: `${owner}/d2.jpg` } },
    { lesson: 2, kind: "required", content: { stage_scene: { type: "color" } } },
    { lesson: 2, kind: "required", content: { stage_scene: { type: "color" } } },
    { lesson: 2, kind: "required", content: { stage_scene: { type: "layout" } } },
    { lesson: 2, kind: "required", content: { stage_scene: { type: "layout" } } },
    { lesson: 2, kind: "challenge", content: { stage_scene: { type: "color" } } },
    { lesson: 1, kind: "challenge", content: { category: "daily", image_path: `${owner}/d3.jpg` } },
  ];

  const questions: Q[] = [];
  for (const [i, s] of specs.entries()) {
    const [q] = await db.rows<{ id: string }>(
      "insert into questions (class_id, lesson, kind, slot_type, sort_order) values ($1, $2, $3, $4, $5) returning id",
      [cls.id, s.lesson, s.kind, (s.content.category as string) ?? (s.content.stage_scene as { type: string }).type, i],
    );
    const c = s.content as { category?: string; image_path?: string; stage_scene?: object };
    const [v] = await db.rows<{ id: string }>(
      `insert into question_versions (question_id, prompt, image_path, category, stage_scene)
       values ($1, $2, $3, $4, $5) returning id`,
      [q.id, `질문 ${i + 1}`, c.image_path ?? null, c.category ?? null, c.stage_scene ? JSON.stringify(c.stage_scene) : null],
    );
    await db.rows(
      "insert into example_answers (question_version_id, concept_ids, marks, explanation) values ($1, $2, $3, $4)",
      [v.id, ["color", "unity"], JSON.stringify([{ x: 0.5, y: 0.5 }]), "같은 색이 반복되어 한 팀처럼 보인다."],
    );
    await db.rows("update questions set current_version_id = $1 where id = $2", [v.id, q.id]);
    questions.push({ id: q.id, versionId: v.id, lesson: s.lesson, kind: s.kind });
  }

  await db.rows("insert into students (class_id, student_key) values ($1, '10101'), ($1, '10102')", [cls.id]);
  if (publish) {
    await db.rows("update classes set status = 'published', published_at = now() where id = $1", [cls.id]);
  }
  return { classId: cls.id, code: cls.code, questions };
}

function answerFor(q: Q) {
  return q.lesson === 1
    ? { concepts: ["color", "repetition"], marks: [{ x: 0.2, y: 0.3 }, { x: 0.8, y: 0.3 }], stage: null }
    : { concepts: ["emphasis"], marks: [{ x: 0.5, y: 0.4, panel: "after" }], stage: { colors: ["blue", "yellow", "blue"] } };
}

async function submit(db: Db, code: string, key: string, q: Q, override: Partial<ReturnType<typeof answerFor> & { text: string }> = {}) {
  const a = { ...answerFor(q), text: "가운데 인물의 노란 의상이 주변과 달라 시선이 먼저 간다.", ...override };
  await db.asAnon();
  const [r] = await db.rows<{ p: { required_total: number; required_done: number; completed: boolean } }>(
    "select student_submit($1, $2, $3, $4, $5, $6, $7, $8) as p",
    [code, key, q.id, q.versionId, a.concepts, JSON.stringify(a.marks), a.stage ? JSON.stringify(a.stage) : null, a.text],
  );
  return r.p;
}

type EnterResult = {
  student: { key: string; character: string | null };
  progress: { required_total: number; required_done: number; completed: boolean };
  questions: Array<{
    kind: string;
    version: { id: string; prompt: string };
    submission: { effect_text: string; self_check: unknown } | null;
    examples: unknown[];
  }>;
};

async function enter(db: Db, code: string, key: string) {
  await db.asAnon();
  const [r] = await db.rows<{ s: EnterResult }>("select student_enter($1, $2) as s", [code, key]);
  return r.s;
}

let db: Db;
beforeEach(async () => {
  db = await createDb();
  await db.addTeacher(TEACHER_A);
  await db.addTeacher(TEACHER_B);
});

describe("개념 데이터", () => {
  it("조형 요소 9개, 조형 원리 13개가 들어 있고 학생도 읽을 수 있다", async () => {
    await db.asAnon();
    const rows = await db.rows<{ kind: string; n: number }>(
      "select kind, count(*)::int as n from concepts group by kind order by kind",
    );
    expect(rows).toEqual([
      { kind: "element", n: 9 },
      { kind: "principle", n: 13 },
    ]);
  });
});

describe("교사 접근 규칙", () => {
  it("다른 교사의 수업, 문항, 학생, 제출을 볼 수 없다", async () => {
    const { classId, code, questions } = await buildClass(db, TEACHER_A);
    await submit(db, code, "10101", questions[0]);

    await db.asTeacher(TEACHER_B);
    expect(await db.rows("select * from classes")).toHaveLength(0);
    expect(await db.rows("select * from questions")).toHaveLength(0);
    expect(await db.rows("select * from question_versions")).toHaveLength(0);
    expect(await db.rows("select * from students")).toHaveLength(0);
    expect(await db.rows("select * from submissions")).toHaveLength(0);
    await db.rows("update classes set title = '탈취' where id = $1", [classId]);

    await db.asTeacher(TEACHER_A);
    const [c] = await db.rows<{ title: string }>("select title from classes where id = $1", [classId]);
    expect(c.title).toBe("1학년 3반 조형 수업");
    expect(await db.rows("select * from submissions")).toHaveLength(1);
  });

  it("다른 교사의 수업에 문항이나 학생을 넣을 수 없다", async () => {
    const { classId } = await buildClass(db, TEACHER_A);
    await db.asTeacher(TEACHER_B);
    expect(await errorOf(db.rows("insert into questions (class_id, lesson, kind, slot_type) values ($1, 1, 'required', 'art')", [classId])))
      .toMatch(/row-level security/);
    expect(await errorOf(db.rows("insert into students (class_id, student_key) values ($1, 'x')", [classId])))
      .toMatch(/row-level security/);
  });

  it("교사는 제출을 직접 쓰거나 고칠 수 없고, 문항 버전도 고칠 수 없다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    await submit(db, code, "10101", questions[0]);
    await db.asTeacher(TEACHER_A);
    expect(await errorOf(db.rows("update submissions set effect_text = '수정'"))).toMatch(/permission denied/);
    expect(await errorOf(db.rows("update question_versions set prompt = '수정'"))).toMatch(/permission denied/);
  });

  it("1차시 버전은 사진과 편이, 2차시 버전은 무대 장면이 있어야 한다", async () => {
    const { questions } = await buildClass(db, TEACHER_A);
    await db.asTeacher(TEACHER_A);
    expect(await errorOf(db.rows(
      "insert into question_versions (question_id, prompt, stage_scene) values ($1, 'x', '{\"type\":\"color\"}')",
      [questions[0].id],
    ))).toMatch(/lesson1_needs_image_and_category/);
    expect(await errorOf(db.rows(
      "insert into question_versions (question_id, prompt, image_path, category) values ($1, 'x', 'a.jpg', 'art')",
      [questions[4].id],
    ))).toMatch(/lesson2_needs_stage_scene/);
  });
});

describe("학생 접근 규칙", () => {
  it("학생(로그인 없음)은 표를 직접 읽거나 쓸 수 없다", async () => {
    await buildClass(db, TEACHER_A);
    await db.asAnon();
    for (const t of ["classes", "questions", "question_versions", "example_answers", "students", "submissions"]) {
      expect(await errorOf(db.rows(`select * from ${t}`))).toMatch(/permission denied/);
    }
  });

  it("수업 코드나 식별값이 틀리거나 공개 전이면 들어갈 수 없다", async () => {
    const { code } = await buildClass(db, TEACHER_A);
    const draft = await buildClass(db, TEACHER_A, { publish: false });
    expect(await errorOf(enter(db, code, "99999"))).toMatch(/invalid_login/);
    expect(await errorOf(enter(db, "ZZZZZZ", "10101"))).toMatch(/invalid_login/);
    expect(await errorOf(enter(db, draft.code, "10101"))).toMatch(/invalid_login/);
  });

  it("코드는 대소문자와 앞뒤 공백을 무시한다", async () => {
    const { code } = await buildClass(db, TEACHER_A);
    const s = await enter(db, ` ${code.toLowerCase()} `, " 10101 ");
    expect(s.student.key).toBe("10101");
  });

  it("캐릭터를 고르면 다시 입장해도 유지된다", async () => {
    const { code } = await buildClass(db, TEACHER_A);
    await db.asAnon();
    await db.rows("select student_set_character($1, '10101', 'girl')", [code]);
    expect((await enter(db, code, "10101")).student.character).toBe("girl");
    expect(await errorOf(db.rows("select student_set_character($1, '10101', 'cat')", [code]))).toMatch(/invalid_character/);
  });

  it("다른 학생의 제출은 내 화면에 나오지 않는다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    await submit(db, code, "10101", questions[0]);
    const other = await enter(db, code, "10102");
    expect(other.questions[0].submission).toBeNull();
    expect(other.progress.required_done).toBe(0);
  });
});

describe("답안 제출", () => {
  it("개념, 근거 표시, 효과 설명이 빠지면 무엇이 빠졌는지 알려준다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    const q = questions[0];
    expect(await errorOf(submit(db, code, "10101", q, { concepts: [] }))).toMatch(/missing_concepts/);
    expect(await errorOf(submit(db, code, "10101", q, { marks: [] }))).toMatch(/missing_marks/);
    expect(await errorOf(submit(db, code, "10101", q, { text: "   " }))).toMatch(/missing_effect/);
  });

  it("근거 위치는 이미지 기준 0~1 비율이어야 하고, 2차시는 전/후 화면을 밝혀야 한다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    expect(await errorOf(submit(db, code, "10101", questions[0], { marks: [{ x: 1.2, y: 0.5 }] }))).toMatch(/invalid_marks/);
    expect(await errorOf(submit(db, code, "10101", questions[4], { marks: [{ x: 0.5, y: 0.5 }] }))).toMatch(/invalid_marks/);
  });

  it("2차시는 조형 원리만 고를 수 있고 비교 상태가 함께 저장된다", async () => {
    const { classId, code, questions } = await buildClass(db, TEACHER_A);
    const q = questions[4];
    expect(await errorOf(submit(db, code, "10101", q, { concepts: ["color"] }))).toMatch(/invalid_concepts/);
    expect(await errorOf(submit(db, code, "10101", q, { stage: null }))).toMatch(/missing_stage_state/);
    await submit(db, code, "10101", q);

    await db.asTeacher(TEACHER_A);
    const [row] = await db.rows<{ stage_state: unknown; marks: unknown }>(
      `select s.stage_state, s.marks from submissions s join students st on st.id = s.student_id
       where st.class_id = $1`, [classId],
    );
    expect(row.stage_state).toEqual({ colors: ["blue", "yellow", "blue"] });
    expect(row.marks).toEqual([{ x: 0.5, y: 0.4, panel: "after" }]);
  });

  it("같은 문항을 다시 보내면 처음 답이 그대로 남고 완료 수는 한 번만 센다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    const first = await submit(db, code, "10101", questions[0]);
    const again = await submit(db, code, "10101", questions[0], { text: "고친 설명" });
    expect(first).toMatchObject({ required_done: 1, already_submitted: false });
    expect(again).toMatchObject({ required_done: 1, already_submitted: true });

    const s = await enter(db, code, "10101");
    expect(s.questions[0].submission?.effect_text).toBe("가운데 인물의 노란 의상이 주변과 달라 시선이 먼저 간다.");
  });

  it("개념은 1~3개까지 고를 수 있다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    expect(await errorOf(submit(db, code, "10101", questions[0], { concepts: ["color", "line", "unity", "rhythm"] })))
      .toMatch(/invalid_concepts/);
    expect(await submit(db, code, "10101", questions[0], { concepts: ["color", "line", "unity"] }))
      .toMatchObject({ required_done: 1 });
  });

  it("자기 점검은 제출한 문항에만 저장되고 다시 입장하면 보인다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    const check = (qid: string, v = ["yes", "some", "no"]) =>
      db.asAnon().then(() => db.rows("select student_self_check($1, '10101', $2, $3, $4, $5)", [code, qid, ...v]));
    expect(await errorOf(check(questions[0].id))).toMatch(/not_submitted/);
    await submit(db, code, "10101", questions[0]);
    expect(await errorOf(check(questions[0].id, ["yes", "maybe", "no"]))).toMatch(/invalid_self_check/);
    await check(questions[0].id);
    const s = await enter(db, code, "10101");
    expect(s.questions[0].submission?.self_check).toEqual({ concept: "yes", marks: "some", effect: "no" });
  });

  it("예시 답변은 제출한 문항에서만 보인다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    await submit(db, code, "10101", questions[0]);
    const s = await enter(db, code, "10101");
    expect(s.questions[0].examples).toHaveLength(1);
    expect(s.questions[1].examples).toHaveLength(0);
  });

  it("필수 8문항을 모두 내면 완주하고, 그때부터 도전 문항을 낼 수 있다", async () => {
    const { code, questions } = await buildClass(db, TEACHER_A);
    const required = questions.filter((q) => q.kind === "required");
    const challenge = questions.filter((q) => q.kind === "challenge");
    expect(required).toHaveLength(8);

    expect(await errorOf(submit(db, code, "10101", challenge[0]))).toMatch(/challenge_locked/);

    let p;
    for (const q of required) p = await submit(db, code, "10101", q);
    expect(p).toMatchObject({ required_total: 8, required_done: 8, completed: true });

    await submit(db, code, "10101", challenge[0]);
    const s = await enter(db, code, "10101");
    expect(s.progress.completed).toBe(true);
    // 도전 문항은 필수 문항 뒤에 온다
    expect(s.questions.slice(-2).every((q: { kind: string }) => q.kind === "challenge")).toBe(true);
  });

  it("다른 수업의 문항으로는 제출할 수 없다", async () => {
    const a = await buildClass(db, TEACHER_A);
    const b = await buildClass(db, TEACHER_B);
    expect(await errorOf(submit(db, a.code, "10101", b.questions[0]))).toMatch(/question_not_found/);
  });
});

describe("수업 복제", () => {
  it("복제본을 고쳐도 이전 반 제출은 학생이 봤던 문항에 그대로 연결된다", async () => {
    const orig = await buildClass(db, TEACHER_A);
    await submit(db, orig.code, "10101", orig.questions[0]);

    await db.asTeacher(TEACHER_A);
    const [{ id: cloneId }] = await db.rows<{ id: string }>("select clone_class($1, '1학년 4반') as id", [orig.classId]);
    const [clone] = await db.rows<{ code: string; status: string; source_class_id: string }>(
      "select code, status, source_class_id from classes where id = $1", [cloneId],
    );
    expect(clone.status).toBe("draft");
    expect(clone.code).not.toBe(orig.code);
    expect(clone.source_class_id).toBe(orig.classId);

    // 복제본 문항 10개, 예시 답변까지 복사, 학생은 복사하지 않음
    const cq = await db.rows<{ id: string; current_version_id: string }>(
      "select id, current_version_id from questions where class_id = $1 order by sort_order", [cloneId],
    );
    expect(cq).toHaveLength(10);
    expect(await db.rows("select * from students where class_id = $1", [cloneId])).toHaveLength(0);
    expect(await db.rows("select * from example_answers where question_version_id = $1", [cq[0].current_version_id]))
      .toHaveLength(1);

    // 복제본 1번 문항을 새 버전으로 수정
    const [nv] = await db.rows<{ id: string }>(
      `insert into question_versions (question_id, prompt, image_path, category)
       values ($1, '새 질문', 'new.jpg', 'daily') returning id`, [cq[0].id],
    );
    await db.rows("update questions set current_version_id = $1 where id = $2", [nv.id, cq[0].id]);

    // 원래 반 학생은 여전히 처음 질문을 본다
    const s = await enter(db, orig.code, "10101");
    expect(s.questions[0].version.prompt).toBe("질문 1");
    expect(s.questions[0].version.id).toBe(orig.questions[0].versionId);
  });

  it("다른 교사의 수업은 복제할 수 없다", async () => {
    const orig = await buildClass(db, TEACHER_A);
    await db.asTeacher(TEACHER_B);
    expect(await errorOf(db.rows("select clone_class($1)", [orig.classId]))).toMatch(/class_not_found/);
  });

  it("제출이 있는 문항은 지울 수 없지만 수업 전체는 지울 수 있다", async () => {
    const orig = await buildClass(db, TEACHER_A);
    await submit(db, orig.code, "10101", orig.questions[0]);
    await db.asTeacher(TEACHER_A);
    expect(await errorOf(db.rows("delete from questions where id = $1", [orig.questions[0].id])))
      .toMatch(/has_submissions/);
    await db.rows("delete from classes where id = $1", [orig.classId]);
    expect(await db.rows("select * from classes")).toHaveLength(0);
  });
});
