// 3단계 학생 기능 점검: 웹앱과 같은 접근 계층(src/lib/student/data.ts)으로 실행한다.
import { beforeEach, describe, expect, it } from "vitest";
import * as student from "../../src/lib/student/data";
import * as teacher from "../../src/lib/teacher/data";
import type { Tx } from "../../src/lib/db/types";
import { createDb, errorOf, type Db } from "./harness";

const A = "00000000-0000-0000-0000-00000000000a";
let db: Db;
let code: string;

const asTeacher = <T,>(fn: (tx: Tx) => Promise<T>) => db.app.run({ role: "authenticated", uid: A }, fn);
const asStudent = <T,>(fn: (tx: Tx) => Promise<T>) => db.app.run({ role: "anon" }, fn);
const enter = (key = "10101") => asStudent((tx) => student.enter(tx, code, key));

beforeEach(async () => {
  db = await createDb();
  await db.addTeacher(A);
  // 필수 8칸을 채우고 도전 1칸(1차시)도 채운 공개 수업
  const classId = await asTeacher((tx) => teacher.createClass(tx, "1학년 3반"));
  const slots = await asTeacher((tx) => teacher.listSlots(tx, classId));
  for (const s of slots) {
    if (s.kind === "challenge" && s.lesson === 2) continue;
    await asTeacher((tx) =>
      teacher.saveQuestion(tx, s.id, {
        slotType: s.slot_type,
        prompt: `질문 ${s.lesson}-${s.no}`,
        imagePath: s.lesson === 1 ? `${A}/11111111-2222-3333-4444-555555555555.jpg` : null,
        examples: [
          {
            concept_ids: [s.lesson === 1 ? "color" : "emphasis"],
            marks: s.lesson === 1 ? [{ x: 0.5, y: 0.5 }] : [],
            explanation: "예시 설명",
          },
        ],
      }),
    );
  }
  await asTeacher((tx) => teacher.addStudents(tx, classId, ["10101", "10102"]));
  await asTeacher((tx) => teacher.publishClass(tx, classId));
  code = (await asTeacher((tx) => teacher.getClass(tx, classId)))!.code;
});

function answer(q: student.StudentQuestion) {
  return {
    questionId: q.id,
    versionId: q.version.id,
    conceptIds: q.lesson === 1 ? ["color", "repetition"] : ["emphasis"],
    marks: q.lesson === 1 ? [{ x: 0.2, y: 0.3 }] : [{ x: 0.5, y: 0.5, panel: "after" as const }],
    stageState: q.lesson === 2 ? { colors: ["blue"] } : null,
    effectText: "같은 색이 반복되어 한 팀처럼 보인다.",
  };
}

describe("학생 흐름", () => {
  it("처음 입장하면 캐릭터 없이 필수 8문항과 도전 1문항이 순서대로 보인다", async () => {
    const s = await enter();
    expect(s.student.character).toBeNull();
    expect(s.progress).toEqual({ required_total: 8, required_done: 0, completed: false });
    expect(s.questions.map((q) => `${q.kind}:${q.lesson}:${q.slot_type}`)).toEqual([
      "required:1:art",
      "required:1:art",
      "required:1:daily",
      "required:1:daily",
      "required:2:color",
      "required:2:color",
      "required:2:layout",
      "required:2:layout",
      "challenge:1:art",
    ]);
    expect(student.nextRequired(s)?.id).toBe(s.questions[0].id);
  });

  it("다시 입장하면 캐릭터와 제출이 남아 있고, 이어서 할 문항은 아직 안 낸 첫 필수 문항이다", async () => {
    await asStudent((tx) => student.setCharacter(tx, code, "10101", "boy"));
    let s = await enter();
    await asStudent((tx) => student.submit(tx, code, "10101", answer(s.questions[0])));
    await asStudent((tx) => student.submit(tx, code, "10101", answer(s.questions[2])));

    s = await enter();
    expect(s.student.character).toBe("boy");
    expect(s.progress.required_done).toBe(2);
    expect(student.nextRequired(s)?.id).toBe(s.questions[1].id);
    expect(s.questions[0].submission?.concept_ids).toEqual(["color", "repetition"]);
    expect(s.questions[0].examples).toHaveLength(1);
    expect(s.questions[1].examples).toHaveLength(0);
  });

  it("같은 답이 다시 전송되면 이미 제출됨으로 돌려주고 완료 수는 그대로다", async () => {
    const s = await enter();
    const first = await asStudent((tx) => student.submit(tx, code, "10101", answer(s.questions[0])));
    const again = await asStudent((tx) => student.submit(tx, code, "10101", answer(s.questions[0])));
    expect(first).toMatchObject({ required_done: 1, already_submitted: false });
    expect(again).toMatchObject({ required_done: 1, already_submitted: true });
  });

  it("자기 점검을 저장하면 다시 입장해도 보인다", async () => {
    const s = await enter();
    await asStudent((tx) => student.submit(tx, code, "10101", answer(s.questions[0])));
    await asStudent((tx) => student.selfCheck(tx, code, "10101", s.questions[0].id, { concept: "yes", marks: "yes", effect: "some" }));
    expect((await enter()).questions[0].submission?.self_check).toEqual({ concept: "yes", marks: "yes", effect: "some" });
  });

  it("필수를 모두 내면 완료되고 도전 문항을 낼 수 있다", async () => {
    let s = await enter();
    expect(await errorOf(asStudent((tx) => student.submit(tx, code, "10101", answer(s.questions[8])))))
      .toMatch(/challenge_locked/);
    for (const q of s.questions.slice(0, 8)) await asStudent((tx) => student.submit(tx, code, "10101", answer(q)));
    s = await enter();
    expect(s.progress.completed).toBe(true);
    expect(student.nextRequired(s)).toBeNull();
    await asStudent((tx) => student.submit(tx, code, "10101", answer(s.questions[8])));
  });

  it("식별값이 틀리면 들어갈 수 없다", async () => {
    expect(await errorOf(enter("99999"))).toMatch(/invalid_login/);
  });
});
