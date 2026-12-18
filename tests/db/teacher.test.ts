// 2단계 교사 기능 점검: 웹앱과 같은 접근 계층(src/lib/teacher/data.ts)으로 실행한다.
import { beforeEach, describe, expect, it } from "vitest";
import * as data from "../../src/lib/teacher/data";
import { expandRange, parseStudentKeys } from "../../src/lib/teacher/students";
import type { Tx } from "../../src/lib/db/types";
import { createDb, errorOf, type Db } from "./harness";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";

let db: Db;
const as = <T,>(uid: string, fn: (tx: Tx) => Promise<T>) => db.app.run({ role: "authenticated", uid }, fn);
const asStudent = <T,>(fn: (tx: Tx) => Promise<T>) => db.app.run({ role: "anon" }, fn);

const example1 = (teacher = A) => ({
  slotType: "art" as const,
  prompt: "형태가 반복되는 곳을 찾아보세요.",
  imagePath: `${teacher}/11111111-2222-3333-4444-555555555555.jpg`,
  examples: [{ concept_ids: ["shape", "repetition"], marks: [{ x: 0.3, y: 0.4 }], explanation: "같은 형태가 반복되어 시선이 이어진다." }],
});
const example2 = {
  slotType: "color" as const,
  prompt: "의상 색을 바꾸어 보세요.",
  imagePath: null,
  examples: [{ concept_ids: ["emphasis"], marks: [], explanation: "가운데 인물에게 시선이 먼저 간다." }],
};

/** 새 수업을 만들고 필수 8칸을 모두 채운다 */
async function readyClass(owner = A) {
  const classId = await as(owner, (tx) => data.createClass(tx, "1학년 3반"));
  const slots = await as(owner, (tx) => data.listSlots(tx, classId));
  for (const s of slots.filter((x) => x.kind === "required")) {
    const input = s.lesson === 1 ? { ...example1(owner), slotType: s.slot_type } : { ...example2, slotType: s.slot_type };
    await as(owner, (tx) => data.saveQuestion(tx, s.id, input));
  }
  return { classId, slots };
}

beforeEach(async () => {
  db = await createDb();
  await db.addTeacher(A);
  await db.addTeacher(B);
});

describe("새 수업", () => {
  it("기본 10칸이 정해진 순서와 종류로 만들어진다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "1학년 3반"));
    const slots = await as(A, (tx) => data.listSlots(tx, classId));
    expect(slots.map((s) => `${s.kind}:${s.lesson}:${s.slot_type}:${s.no}`)).toEqual([
      "required:1:art:1",
      "required:1:art:2",
      "required:1:daily:3",
      "required:1:daily:4",
      "required:2:color:1",
      "required:2:color:2",
      "required:2:layout:3",
      "required:2:layout:4",
      "challenge:1:art:1",
      "challenge:2:color:1",
    ]);
    const [cls] = await as(A, data.listClasses);
    expect(cls).toMatchObject({ title: "1학년 3반", status: "draft", required_total: 8, required_saved: 0 });
    expect(cls.code).toMatch(/^[A-Z2-9]{6}$/);
  });

  it("다른 교사의 수업 목록에는 보이지 않는다", async () => {
    await as(A, (tx) => data.createClass(tx, "A의 수업"));
    expect(await as(B, data.listClasses)).toHaveLength(0);
  });

  it("수업 코드는 교사가 바꿀 수 없다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "1학년 3반"));
    expect(await errorOf(as(A, (tx) => tx.query("update classes set code = 'AAAAAA' where id = $1", [classId]))))
      .toMatch(/class_code_locked/);
  });
});

describe("문항 저장", () => {
  it("1차시는 사진, 질문, 예시의 개념·근거 위치·설명이 있어야 한다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    const [s] = await as(A, (tx) => data.listSlots(tx, classId));
    const save = (patch: object) => as(A, (tx) => data.saveQuestion(tx, s.id, { ...example1(), ...patch }));

    expect(await errorOf(save({ prompt: "  " }))).toMatch(/missing_prompt/);
    expect(await errorOf(save({ imagePath: null }))).toMatch(/missing_image/);
    expect(await errorOf(save({ imagePath: `${B}/x.jpg` }))).toMatch(/invalid_image_path/);
    expect(await errorOf(save({ slotType: "color" }))).toMatch(/invalid_slot_type/);
    expect(await errorOf(save({ examples: [{ concept_ids: [], marks: [{ x: 0.1, y: 0.1 }], explanation: "설명" }] })))
      .toMatch(/example_missing_concepts:1/);
    expect(await errorOf(save({ examples: [{ concept_ids: ["color"], marks: [], explanation: "설명" }] })))
      .toMatch(/example_missing_marks:1/);
    expect(await errorOf(save({ examples: [{ concept_ids: ["color"], marks: [{ x: 0.1, y: 0.1 }], explanation: "" }] })))
      .toMatch(/example_missing_explanation:1/);

    await save({});
    const detail = await as(A, (tx) => data.getSlot(tx, s.id));
    expect(detail).toMatchObject({ prompt: "형태가 반복되는 곳을 찾아보세요.", example_count: 1 });
    expect(detail!.examples[0]).toEqual(example1().examples[0]);
  });

  it("2차시 예시는 조형 원리만 고를 수 있고, 근거 위치는 비워 둘 수 있다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    const s = (await as(A, (tx) => data.listSlots(tx, classId))).find((x) => x.lesson === 2)!;
    expect(await errorOf(as(A, (tx) => data.saveQuestion(tx, s.id, {
      ...example2, examples: [{ concept_ids: ["color"], marks: [], explanation: "색" }],
    })))).toMatch(/example_invalid_concepts:1/);
    await as(A, (tx) => data.saveQuestion(tx, s.id, example2));
    expect((await as(A, (tx) => data.getSlot(tx, s.id)))!.prompt).toBe("의상 색을 바꾸어 보세요.");
  });

  it("바뀐 것이 없으면 새 버전을 만들지 않고, 고치면 새 버전을 만든다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    const [s] = await as(A, (tx) => data.listSlots(tx, classId));
    const v1 = await as(A, (tx) => data.saveQuestion(tx, s.id, example1()));
    const same = await as(A, (tx) => data.saveQuestion(tx, s.id, example1()));
    const v2 = await as(A, (tx) => data.saveQuestion(tx, s.id, { ...example1(), prompt: "고친 질문" }));
    expect(same).toBe(v1);
    expect(v2).not.toBe(v1);
  });

  it("다른 교사의 문항은 저장할 수 없다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    const [s] = await as(A, (tx) => data.listSlots(tx, classId));
    expect(await errorOf(as(B, (tx) => data.saveQuestion(tx, s.id, example1(B))))).toMatch(/question_not_found/);
  });

  it("공개 후 고쳐도 이미 제출한 학생은 원래 질문, 아직 안 낸 학생은 새 질문을 본다", async () => {
    const { classId, slots } = await readyClass();
    await as(A, (tx) => data.addStudents(tx, classId, ["10101", "10102"]));
    await as(A, (tx) => data.publishClass(tx, classId));
    const [{ code }] = await as(A, data.listClasses);
    const first = slots[0];
    const detail = await as(A, (tx) => tx.query<{ v: string }>("select current_version_id as v from questions where id = $1", [first.id]));

    await asStudent((tx) => tx.query("select student_submit($1, '10101', $2, $3, $4, $5::jsonb, null, $6)", [
      code, first.id, detail[0].v, ["shape"], JSON.stringify([{ x: 0.5, y: 0.5 }]), "형태가 반복된다.",
    ]));
    expect((await as(A, (tx) => data.getSlot(tx, first.id)))!.submission_count).toBe(1);

    await as(A, (tx) => data.saveQuestion(tx, first.id, { ...example1(), prompt: "고친 질문" }));
    const enter = (key: string) =>
      asStudent(async (tx) => (await tx.query<{ s: { questions: Array<{ version: { prompt: string } }> } }>(
        "select student_enter($1, $2) as s", [code, key]))[0].s);
    expect((await enter("10101")).questions[0].version.prompt).toBe("형태가 반복되는 곳을 찾아보세요.");
    expect((await enter("10102")).questions[0].version.prompt).toBe("고친 질문");
  });
});

describe("칸 관리", () => {
  it("같은 차시·구분 안에서만 순서를 바꾸고, 끝에서는 그대로 둔다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    const before = await as(A, (tx) => data.listSlots(tx, classId));
    const [s1, s2] = before;
    await as(A, (tx) => data.moveSlot(tx, s2.id, -1));
    await as(A, (tx) => data.moveSlot(tx, s2.id, -1)); // 이미 맨 위
    const after = await as(A, (tx) => data.listSlots(tx, classId));
    expect(after.slice(0, 2).map((s) => s.id)).toEqual([s2.id, s1.id]);
    // 2차시 칸은 그대로
    expect(after.slice(4, 8).map((s) => s.id)).toEqual(before.slice(4, 8).map((s) => s.id));
  });

  it("칸을 더하면 그 묶음의 맨 끝에 붙고, 제출이 없는 칸은 지울 수 있다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    const id = await as(A, (tx) => data.addSlot(tx, classId, 1, "required", "daily"));
    let slots = await as(A, (tx) => data.listSlots(tx, classId));
    expect(slots[4]).toMatchObject({ id, lesson: 1, slot_type: "daily", no: 5 });
    await as(A, (tx) => data.deleteSlot(tx, id));
    slots = await as(A, (tx) => data.listSlots(tx, classId));
    expect(slots).toHaveLength(10);
  });
});

describe("학생 등록", () => {
  it("중복과 이미 있는 식별값은 건너뛰고 새로 등록한 수만 센다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    expect(await as(A, (tx) => data.addStudents(tx, classId, ["10301", "10302", "10302", " "]))).toBe(2);
    expect(await as(A, (tx) => data.addStudents(tx, classId, ["10302", "10303"]))).toBe(1);
    const list = await as(A, (tx) => data.listStudents(tx, classId));
    expect(list.map((s) => s.student_key)).toEqual(["10301", "10302", "10303"]);
    await as(A, (tx) => data.deleteStudent(tx, list[0].id));
    expect(await as(A, (tx) => data.listStudents(tx, classId))).toHaveLength(2);
  });

  it("다른 교사의 수업에는 학생을 등록할 수 없다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    expect(await errorOf(as(B, (tx) => data.addStudents(tx, classId, ["1"])))).toMatch(/class_not_found/);
  });

  it("붙여넣기와 번호 범위 도우미", () => {
    expect(parseStudentKeys("10301\r\n10302\t10303, 10301\n\n")).toEqual(["10301", "10302", "10303"]);
    expect(expandRange("01", "03")).toEqual(["01", "02", "03"]);
    expect(expandRange("10329", "10331")).toEqual(["10329", "10330", "10331"]);
    expect(expandRange("5", "3")).toBeNull();
    expect(expandRange("1", "300")).toBeNull();
    expect(expandRange("a", "3")).toBeNull();
  });
});

describe("공개", () => {
  it("빠진 것을 알려 주고, 다 채우면 공개되어 학생이 들어올 수 있다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    const issues = await as(A, (tx) => data.publishIssues(tx, classId));
    expect(issues.filter((i) => i.code === "not_saved")).toHaveLength(8);
    expect(issues.at(-1)).toEqual({ code: "no_students", lesson: 0, no: 0 });
    expect(await errorOf(as(A, (tx) => data.publishClass(tx, classId)))).toMatch(/publish_blocked/);

    const ready = await readyClass();
    expect(await as(A, (tx) => data.publishIssues(tx, ready.classId))).toEqual([
      { code: "no_students", lesson: 0, no: 0 },
    ]);
    await as(A, (tx) => data.addStudents(tx, ready.classId, ["10101"]));
    expect(await as(A, (tx) => data.publishIssues(tx, ready.classId))).toEqual([]);
    await as(A, (tx) => data.publishClass(tx, ready.classId));

    const cls = await as(A, (tx) => data.getClass(tx, ready.classId));
    expect(cls!.status).toBe("published");
    const s = await asStudent(async (tx) =>
      (await tx.query<{ s: { questions: Array<{ kind: string }> } }>("select student_enter($1, '10101') as s", [cls!.code]))[0].s);
    // 비어 있는 도전 칸 2개는 학생에게 보이지 않는다
    expect(s.questions).toHaveLength(8);

    await as(A, (tx) => data.unpublishClass(tx, ready.classId));
    expect(await errorOf(asStudent((tx) => tx.query("select student_enter($1, '10101')", [cls!.code]))))
      .toMatch(/invalid_login/);
  });

  it("예시 답변이 없는 필수 문항도 알려 준다", async () => {
    const classId = await as(A, (tx) => data.createClass(tx, "수업"));
    const [s] = await as(A, (tx) => data.listSlots(tx, classId));
    await as(A, (tx) => data.saveQuestion(tx, s.id, { ...example1(), examples: [] }));
    const issues = await as(A, (tx) => data.publishIssues(tx, classId));
    expect(issues[0]).toEqual({ code: "not_saved", lesson: 1, no: 2 });
    expect(issues.find((i) => i.code === "no_example")).toEqual({ code: "no_example", lesson: 1, no: 1 });
  });

  it("복제하면 칸 종류도 함께 복사된다", async () => {
    const { classId } = await readyClass();
    const [{ id }] = await as(A, (tx) => tx.query<{ id: string }>("select clone_class($1) as id", [classId]));
    const slots = await as(A, (tx) => data.listSlots(tx, id));
    expect(slots.map((s) => s.slot_type)).toEqual(["art", "art", "daily", "daily", "color", "color", "layout", "layout", "art", "color"]);
  });
});
