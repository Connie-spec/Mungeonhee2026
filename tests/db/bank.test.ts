// 문항 은행 방식 점검: 웹앱과 같은 접근 계층(src/lib/*/data.ts)으로 실행한다.
import { beforeEach, describe, expect, it } from "vitest";
import * as student from "../../src/lib/student/data";
import * as teacher from "../../src/lib/teacher/data";
import type { Tx } from "../../src/lib/db/types";
import { createDb, errorOf, type Db } from "./harness";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const IMG = `${A}/11111111-2222-4333-8444-555555555555.jpg`;
const BLUE5 = ["#2563eb", "#2563eb", "#2563eb", "#2563eb", "#2563eb"];
const YELLOW_MID = ["#2563eb", "#2563eb", "#facc15", "#2563eb", "#2563eb"];

let db: Db;
const asTeacher = <T,>(fn: (tx: Tx) => Promise<T>, uid = A) => db.app.run({ role: "authenticated", uid }, fn);
const asStudent = <T,>(fn: (tx: Tx) => Promise<T>) => db.app.run({ role: "anon" }, fn);

async function photoQuestion(n: number) {
  const id = await asTeacher((tx) => teacher.createQuestion(tx, "photo", IMG));
  await asTeacher((tx) =>
    teacher.saveQuestion(tx, id, {
      category: n % 2 ? "art" : "daily",
      prompt: `사진 질문 ${n}`,
      imagePath: IMG,
      scene: null,
      examples: [{ concept_ids: ["color"], marks: [{ x: 0.5, y: 0.5 }], explanation: "예시 설명" }],
    }),
  );
  return id;
}

async function colorQuestion() {
  const id = await asTeacher((tx) => teacher.createQuestion(tx, "color"));
  await asTeacher((tx) =>
    teacher.saveQuestion(tx, id, {
      category: null,
      prompt: "의상 색을 바꾸어 비교해 보세요.",
      imagePath: null,
      scene: { colors: BLUE5 },
      examples: [{ concept_ids: ["emphasis"], marks: [], explanation: "가운데가 눈에 띈다." }],
    }),
  );
  return id;
}

function answerFor(item: student.RoundItem) {
  const color = item.question!.type === "color";
  return {
    questionId: item.question_id,
    conceptIds: color ? ["emphasis"] : ["color", "repetition"],
    marks: [{ x: 0.2, y: 0.3 }],
    stageState: color ? { final: YELLOW_MID, candidates: [YELLOW_MID] } : null,
    effectText: "같은 색이 반복되어 한 팀처럼 보인다.",
  };
}

async function answerAll(no: string, name: string) {
  let s = await asStudent((tx) => student.startRound(tx, no, name));
  for (const item of s.round!.items) {
    await asStudent((tx) => student.submit(tx, no, name, { roundId: s.round!.id, ...answerFor(item) }));
  }
  s = await asStudent((tx) => student.load(tx, no, name));
  return s;
}

beforeEach(async () => {
  db = await createDb();
  await db.addTeacher(A);
  await db.addTeacher(B);
});

describe("개념 데이터", () => {
  it("조형 요소 9개, 조형 원리 13개가 들어 있고 학생도 읽을 수 있다", async () => {
    const rows = await asStudent((tx) =>
      tx.query<{ kind: string; n: number }>("select kind, count(*)::int as n from concepts group by kind order by kind"),
    );
    expect(rows).toEqual([
      { kind: "element", n: 9 },
      { kind: "principle", n: 13 },
    ]);
  });
});

describe("문항 은행 (교사)", () => {
  it("새 문항은 '작성 중'이고, 모든 칸을 채워 저장하면 '준비됨'이 된다", async () => {
    const id = await asTeacher((tx) => teacher.createQuestion(tx, "photo", IMG));
    let q = await asTeacher((tx) => teacher.getQuestion(tx, id));
    expect(q).toMatchObject({ type: "photo", category: "art", image_path: IMG, ready: false, no: 1 });

    const save = (patch: Partial<Parameters<typeof teacher.saveQuestion>[2]>) =>
      errorOf(
        asTeacher((tx) =>
          teacher.saveQuestion(tx, id, {
            category: "art",
            prompt: "질문",
            imagePath: IMG,
            scene: null,
            examples: [{ concept_ids: ["color"], marks: [{ x: 0.1, y: 0.1 }], explanation: "설명" }],
            ...patch,
          }),
        ),
      );
    expect(await save({ prompt: " " })).toBe("missing_prompt");
    expect(await save({ imagePath: null })).toBe("missing_image");
    expect(await save({ imagePath: `${B}/11111111-2222-4333-8444-555555555555.jpg` })).toBe("invalid_image_path");
    expect(await save({ examples: [] })).toBe("missing_examples");
    expect(await save({ examples: [{ concept_ids: [], marks: [{ x: 0.1, y: 0.1 }], explanation: "설명" }] })).toBe(
      "example_missing_concepts:1",
    );
    expect(await save({ examples: [{ concept_ids: ["color"], marks: [], explanation: "설명" }] })).toBe(
      "example_missing_marks:1",
    );
    expect(await save({})).toBe("(no error)");
    q = await asTeacher((tx) => teacher.getQuestion(tx, id));
    expect(q).toMatchObject({ ready: true, prompt: "질문" });
  });

  it("의상 색 문항은 색 5개, 개념은 조형 요소·원리 모두, 예시 근거 위치는 없어도 된다", async () => {
    const id = await asTeacher((tx) => teacher.createQuestion(tx, "color"));
    expect((await asTeacher((tx) => teacher.getQuestion(tx, id)))!.scene).toEqual(teacher.DEFAULT_SCENE);
    const save = (scene: { colors: string[] }, concept = "emphasis") =>
      errorOf(
        asTeacher((tx) =>
          teacher.saveQuestion(tx, id, {
            category: null,
            prompt: "질문",
            imagePath: null,
            scene,
            examples: [{ concept_ids: [concept], marks: [], explanation: "설명" }],
          }),
        ),
      );
    expect(await save({ colors: BLUE5.slice(0, 4) })).toBe("invalid_scene");
    expect(await save({ colors: [...BLUE5.slice(0, 4), "blue"] })).toBe("invalid_scene");
    expect(await save({ colors: BLUE5 }, "nope")).toBe("example_invalid_concepts:1");
    expect(await save({ colors: BLUE5 }, "color")).toBe("(no error)");
    expect(await save({ colors: YELLOW_MID })).toBe("(no error)");
  });

  it("다른 교사의 문항은 보거나 고칠 수 없다", async () => {
    const id = await photoQuestion(1);
    expect(await asTeacher((tx) => teacher.listBank(tx), B)).toEqual([]);
    expect(await errorOf(asTeacher((tx) => teacher.deleteQuestion(tx, id), B))).toBe("question_not_found");
  });

  it("학생 답이 있는 문항은 지울 수 없고 숨기기만 할 수 있다. 숨긴 문항은 새 판에 나오지 않는다", async () => {
    const used = await photoQuestion(1);
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    await answerAll("10301", "김민지");
    expect(await errorOf(asTeacher((tx) => teacher.deleteQuestion(tx, used)))).toBe("has_submissions");
    await asTeacher((tx) => teacher.setHidden(tx, used, true));
    const fresh = await photoQuestion(2);
    const s = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    expect(s.round!.items.map((i) => i.question_id)).toEqual([fresh]);

    const unused = await asTeacher((tx) => teacher.createQuestion(tx, "color"));
    expect(await errorOf(asTeacher((tx) => teacher.deleteQuestion(tx, unused)))).toBe("(no error)");
  });
});

describe("학생 입장", () => {
  it("학번 + 이름으로 바로 들어가고, 같은 학번·이름이면 같은 학생이다", async () => {
    const s1 = await asStudent((tx) => student.enter(tx, " 10301 ", "김  민지"));
    expect(s1.student).toMatchObject({ no: "10301", name: "김 민지", character: null });
    expect(s1.round).toBeNull();
    const s2 = await asStudent((tx) => student.enter(tx, "10301", "김 민지"));
    expect(s2.student.id).toBe(s1.student.id);
    const other = await asStudent((tx) => student.enter(tx, "10301", "이서준"));
    expect(other.student.id).not.toBe(s1.student.id);
  });

  it("학번이나 이름이 비었거나 너무 길면 들어갈 수 없다", async () => {
    expect(await errorOf(asStudent((tx) => student.enter(tx, "", "김민지")))).toBe("missing_no");
    expect(await errorOf(asStudent((tx) => student.enter(tx, "10301", " ")))).toBe("missing_name");
    expect(await errorOf(asStudent((tx) => student.enter(tx, "1".repeat(21), "김민지")))).toBe("no_too_long");
    expect(await errorOf(asStudent((tx) => student.enter(tx, "10301", "가".repeat(21))))).toBe("name_too_long");
    expect(await errorOf(asStudent((tx) => student.load(tx, "99999", "없는사람")))).toBe("invalid_login");
  });

  it("캐릭터를 고르면 다시 들어와도 남아 있다", async () => {
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    await asStudent((tx) => student.setCharacter(tx, "10301", "김민지", "boy"));
    expect((await asStudent((tx) => student.load(tx, "10301", "김민지"))).student.character).toBe("boy");
  });

  it("학생은 표를 직접 읽거나 쓸 수 없다", async () => {
    for (const t of ["bank_questions", "students", "rounds", "answers"]) {
      expect(await errorOf(asStudent((tx) => tx.query(`select * from ${t}`)))).toMatch(/permission denied/);
    }
  });
});

describe("연습 판", () => {
  it("문항이 없으면 시작할 수 없다", async () => {
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    expect(await errorOf(asStudent((tx) => student.startRound(tx, "10301", "김민지")))).toBe("bank_empty");
  });

  it("준비된 문항 중 10개를 고르고, 작성 중인 문항은 나오지 않는다. 예시는 답한 뒤에만 보인다", async () => {
    for (let i = 1; i <= 12; i++) await photoQuestion(i);
    await asTeacher((tx) => teacher.createQuestion(tx, "photo", IMG)); // 작성 중
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    const s = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    expect(s.bank_size).toBe(12);
    expect(s.round!.items).toHaveLength(10);
    expect(new Set(s.round!.items.map((i) => i.question_id)).size).toBe(10);
    expect(s.round!.items.every((i) => i.question!.prompt.startsWith("사진 질문"))).toBe(true);
    expect(s.round!.items.every((i) => i.examples.length === 0 && !("examples" in i.question!))).toBe(true);

    // 끝나지 않은 판이 있으면 같은 판을 돌려준다
    const again = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    expect(again.round!.id).toBe(s.round!.id);

    const first = s.round!.items[0];
    const r = await asStudent((tx) =>
      student.submit(tx, "10301", "김민지", { roundId: s.round!.id, ...answerFor(first) }),
    );
    expect(r).toEqual({ already_submitted: false, finished: false });
    const after = await asStudent((tx) => student.load(tx, "10301", "김민지"));
    expect(after.round!.items[0].examples).toHaveLength(1);
    expect(student.nextItem(after)!.question_id).toBe(s.round!.items[1].question_id);
  });

  it("10문항을 모두 답하면 완주하고, 다음 판은 안 푼 문항부터 나온다", async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 15; i++) ids.push(await photoQuestion(i));
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    const s1 = await answerAll("10301", "김민지");
    expect(s1.round!.finished).toBe(true);
    expect(s1.rounds_finished).toBe(1);
    expect(s1.answered_total).toBe(10);

    const s2 = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    expect(s2.round!.id).not.toBe(s1.round!.id);
    const firstIds = new Set(s1.round!.items.map((i) => i.question_id));
    const secondIds = s2.round!.items.map((i) => i.question_id);
    // 안 푼 5개가 모두 들어 있고, 나머지 5개는 푼 문항에서 채운다
    expect(secondIds.filter((id) => !firstIds.has(id))).toHaveLength(5);
    expect(secondIds).toHaveLength(10);
  });

  it("같은 답이 다시 전송되면 처음 답을 그대로 두고, 판에 없는 문항은 낼 수 없다", async () => {
    await photoQuestion(1);
    const outside = await photoQuestion(2);
    await asTeacher((tx) => teacher.setHidden(tx, outside, true));
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    const s = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    const item = s.round!.items[0];
    await asStudent((tx) => student.submit(tx, "10301", "김민지", { roundId: s.round!.id, ...answerFor(item) }));
    const dup = await asStudent((tx) =>
      student.submit(tx, "10301", "김민지", { roundId: s.round!.id, ...answerFor(item), effectText: "다른 답" }),
    );
    expect(dup).toEqual({ already_submitted: true, finished: true });
    const loaded = await asStudent((tx) => student.load(tx, "10301", "김민지"));
    expect(loaded.round!.items[0].answer!.effect_text).toBe("같은 색이 반복되어 한 팀처럼 보인다.");
    expect(
      await errorOf(
        asStudent((tx) =>
          student.submit(tx, "10301", "김민지", { roundId: s.round!.id, ...answerFor(item), questionId: outside }),
        ),
      ),
    ).toBe("question_not_found");
  });

  it("판 도중 교사가 아직 안 푼 문항을 지우면, 남은 문항만 답해도 완주한다", async () => {
    const keep = await photoQuestion(1);
    const gone = await photoQuestion(2);
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    const s = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    await asTeacher((tx) => teacher.deleteQuestion(tx, gone));
    const item = s.round!.items.find((i) => i.question_id === keep)!;
    const r = await asStudent((tx) => student.submit(tx, "10301", "김민지", { roundId: s.round!.id, ...answerFor(item) }));
    expect(r.finished).toBe(true);
    const loaded = await asStudent((tx) => student.load(tx, "10301", "김민지"));
    expect(loaded.round!.items.find((i) => i.question_id === gone)!.question).toBeNull();
  });

  it("빠진 항목과 잘못된 내용을 알려 준다", async () => {
    await photoQuestion(1);
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    const s = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    const base = { roundId: s.round!.id, ...answerFor(s.round!.items[0]) };
    const send = (patch: Partial<typeof base>) =>
      errorOf(asStudent((tx) => student.submit(tx, "10301", "김민지", { ...base, ...patch })));
    expect(await send({ conceptIds: [] })).toBe("missing_concepts");
    expect(await send({ marks: [] })).toBe("missing_marks");
    expect(await send({ effectText: " " })).toBe("missing_effect");
    expect(await send({ conceptIds: ["color", "line", "point", "plane"] })).toBe("invalid_concepts");
    expect(await send({ marks: [{ x: 1.5, y: 0.2 }] })).toBe("invalid_marks");
    expect(await send({ stageState: { final: BLUE5, candidates: [] } })).toBe("invalid_stage_state");
  });

  it("의상 색 문항은 최종 선택한 색과 후보(3개까지)를 함께 저장하고, 조형 요소도 고를 수 있다", async () => {
    await colorQuestion();
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    const s = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    const item = s.round!.items[0];
    expect(item.question).toMatchObject({ type: "color", scene: { colors: BLUE5 } });
    const base = { roundId: s.round!.id, ...answerFor(item) };
    const send = (patch: Partial<typeof base>) =>
      errorOf(asStudent((tx) => student.submit(tx, "10301", "김민지", { ...base, ...patch })));
    expect(await send({ stageState: null })).toBe("missing_final");
    expect(await send({ stageState: { final: ["#fff"], candidates: [] } })).toBe("missing_final");
    expect(await send({ stageState: { final: YELLOW_MID, candidates: [BLUE5, BLUE5, BLUE5, BLUE5] } })).toBe(
      "invalid_stage_state",
    );
    expect(await send({ conceptIds: ["nope"] })).toBe("invalid_concepts");
    expect(await send({ conceptIds: ["color", "emphasis"] })).toBe("(no error)");

    const loaded = await asStudent((tx) => student.load(tx, "10301", "김민지"));
    expect(loaded.round!.items[0].answer!.stage_state).toEqual({ final: YELLOW_MID, candidates: [YELLOW_MID] });
  });

  it("자기 점검은 답한 문항에만 저장된다", async () => {
    await photoQuestion(1);
    await photoQuestion(2);
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    const s = await asStudent((tx) => student.startRound(tx, "10301", "김민지"));
    const [a, b] = s.round!.items;
    await asStudent((tx) => student.submit(tx, "10301", "김민지", { roundId: s.round!.id, ...answerFor(a) }));
    const v = { concept: "yes", marks: "some", effect: "no" } as const;
    await asStudent((tx) => student.selfCheck(tx, "10301", "김민지", s.round!.id, a.question_id, v));
    expect(
      await errorOf(asStudent((tx) => student.selfCheck(tx, "10301", "김민지", s.round!.id, b.question_id, v))),
    ).toBe("not_submitted");
    const loaded = await asStudent((tx) => student.load(tx, "10301", "김민지"));
    expect(loaded.round!.items.find((i) => i.question_id === a.question_id)!.answer!.self_check).toEqual(v);
  });
});

describe("학생 답 보기 (교사)", () => {
  it("교사는 학생 목록과 답을 보고, 문항을 고쳐도 답에는 그때의 문항이 남는다", async () => {
    const id = await photoQuestion(1);
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    await answerAll("10301", "김민지");
    await asTeacher((tx) =>
      teacher.saveQuestion(tx, id, {
        category: "daily",
        prompt: "고친 질문",
        imagePath: IMG,
        scene: null,
        examples: [{ concept_ids: ["line"], marks: [{ x: 0.1, y: 0.1 }], explanation: "새 예시" }],
      }),
    );
    const [row] = await asTeacher((tx) => teacher.listStudents(tx));
    expect(row).toMatchObject({ student_no: "10301", name: "김민지", answer_count: 1, rounds_finished: 1 });
    const answers = await asTeacher((tx) => teacher.listAnswers(tx, row.id));
    expect(answers).toHaveLength(1);
    expect(answers[0].snapshot).toMatchObject({ prompt: "사진 질문 1", examples: [{ explanation: "예시 설명" }] });
    expect(answers[0].question_no).toBe(1);
  });

  it("교사도 학생 답을 직접 고칠 수 없다", async () => {
    await photoQuestion(1);
    await asStudent((tx) => student.enter(tx, "10301", "김민지"));
    await answerAll("10301", "김민지");
    expect(await errorOf(asTeacher((tx) => tx.query("update answers set effect_text = 'x'")))).toMatch(
      /permission denied/,
    );
  });
});

describe("문항 사진 저장", () => {
  const path = `${A}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg`;
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

  it("교사는 자기 폴더에만 올릴 수 있고, 학생은 읽을 수 있다", async () => {
    const put = (p: string, as: "t" | "s") => {
      const fn = (tx: Tx) =>
        tx.query("insert into question_images (path, content_type, data) values ($1, 'image/jpeg', $2)", [p, bytes]);
      return as === "t" ? asTeacher(fn) : asStudent(fn);
    };
    await put(path, "t");
    expect(await errorOf(put(`${B}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg`, "t"))).toMatch(/row-level security/);
    expect(await errorOf(put(path, "s"))).toMatch(/permission denied/);
    const [row] = await asStudent((tx) =>
      tx.query<{ data: Uint8Array }>("select data from question_images where path = $1", [path]),
    );
    expect(Buffer.from(row.data)).toEqual(bytes);
  });
});

describe("사진·영상 문항 (GIF·MP4·유튜브)", () => {
  async function mediaQuestion(media: teacher.Media | null) {
    const id = await asTeacher((tx) => teacher.createQuestion(tx, "photo", IMG));
    const err = await errorOf(
      asTeacher((tx) =>
        teacher.saveQuestion(tx, id, {
          category: "daily",
          prompt: "자료를 보고 답하세요",
          imagePath: IMG,
          scene: null,
          media,
          examples: [{ concept_ids: ["rhythm"], marks: [{ x: 0.3, y: 0.4 }], explanation: "반복이 리듬을 만든다." }],
        }),
      ),
    );
    return { id, err };
  }

  it("유튜브는 영상 id와 시작·끝 시간을 확인해 저장한다", async () => {
    expect((await mediaQuestion({ kind: "youtube", id: "short", start: null, end: null })).err).toBe("invalid_media");
    expect((await mediaQuestion({ kind: "youtube", id: "dQw4w9WgXcQ", start: 90, end: 80 })).err).toBe("invalid_media");
    const { id, err } = await mediaQuestion({ kind: "youtube", id: "dQw4w9WgXcQ", start: 80, end: 105 });
    expect(err).toBe("(no error)");
    expect((await asTeacher((tx) => teacher.getQuestion(tx, id)))!.media).toEqual({
      kind: "youtube",
      id: "dQw4w9WgXcQ",
      start: 80,
      end: 105,
    });
  });

  it("GIF·MP4는 내가 올린 파일 경로만 쓸 수 있다", async () => {
    const gif = `${A}/11111111-2222-4333-8444-666666666666.gif`;
    expect((await mediaQuestion({ kind: "gif", path: gif })).err).toBe("(no error)");
    expect((await mediaQuestion({ kind: "mp4", path: gif })).err).toBe("invalid_media");
    expect((await mediaQuestion({ kind: "mp4", path: `${B}/11111111-2222-4333-8444-666666666666.mp4` })).err).toBe(
      "invalid_media",
    );
    // 대표 장면에 GIF·MP4를 쓰면 안 된다(근거 표시는 정지 사진 위)
    const id = await asTeacher((tx) => teacher.createQuestion(tx, "photo", IMG));
    const err = await errorOf(
      asTeacher((tx) =>
        teacher.saveQuestion(tx, id, {
          category: "art",
          prompt: "질문",
          imagePath: gif,
          scene: null,
          examples: [{ concept_ids: ["color"], marks: [{ x: 0.5, y: 0.5 }], explanation: "설명" }],
        }),
      ),
    );
    expect(err).toBe("invalid_image_path");
  });

  it("학생은 자료를 받고, 답에는 그때 본 자료가 남는다", async () => {
    const yt: teacher.Media = { kind: "youtube", id: "dQw4w9WgXcQ", start: 10, end: null };
    const { id } = await mediaQuestion(yt);
    await asStudent((tx) => student.enter(tx, "10302", "이서준"));
    const s = await asStudent((tx) => student.startRound(tx, "10302", "이서준"));
    const item = s.round!.items[0];
    expect(item.question).toMatchObject({ type: "photo", image_path: IMG, media: yt });
    await asStudent((tx) =>
      student.submit(tx, "10302", "이서준", {
        roundId: s.round!.id,
        questionId: id,
        conceptIds: ["rhythm"],
        marks: [{ x: 0.5, y: 0.5 }],
        stageState: null,
        effectText: "반복되어 리듬감이 있다.",
      }),
    );
    // 교사가 자료를 바꿔도 학생 답에는 그때 본 자료가 남는다
    await asTeacher((tx) =>
      teacher.saveQuestion(tx, id, {
        category: "daily",
        prompt: "자료를 보고 답하세요",
        imagePath: IMG,
        scene: null,
        media: null,
        examples: [{ concept_ids: ["rhythm"], marks: [{ x: 0.3, y: 0.4 }], explanation: "설명" }],
      }),
    );
    const st = (await asTeacher((tx) => teacher.listStudents(tx))).find((x) => x.student_no === "10302")!;
    const [answer] = await asTeacher((tx) => teacher.listAnswers(tx, st.id));
    expect(answer.snapshot.media).toEqual(yt);
  });

  it("문항 파일 저장소는 GIF·MP4를 받고 다른 종류는 거절한다", async () => {
    const put = (path: string, type: string) =>
      errorOf(
        asTeacher((tx) =>
          tx.query("insert into question_images (path, content_type, data) values ($1, $2, $3)", [path, type, Buffer.from([1, 2, 3])]),
        ),
      );
    expect(await put(`${A}/11111111-2222-4333-8444-777777777777.gif`, "image/gif")).toBe("(no error)");
    expect(await put(`${A}/11111111-2222-4333-8444-888888888888.mp4`, "video/mp4")).toBe("(no error)");
    expect(await put(`${A}/11111111-2222-4333-8444-999999999999.mov`, "video/quicktime")).not.toBe("(no error)");
  });
});

describe("의상 색 문항: 이미지 무대", () => {
  const PHOTO = `${A}/11111111-2222-4333-8444-aaaaaaaaaaaa.jpg`;
  const MASK1 = `${A}/11111111-2222-4333-8444-bbbbbbbbbbbb.png`;
  const MASK2 = `${A}/11111111-2222-4333-8444-cccccccccccc.png`;
  const scene = {
    kind: "image" as const,
    image_path: PHOTO,
    regions: [
      { name: "1번 인물 상의", mask_path: MASK1 },
      { name: "2번 인물 바지", mask_path: MASK2 },
    ],
  };

  async function imageQuestion(s: unknown) {
    const id = await asTeacher((tx) => teacher.createQuestion(tx, "color"));
    const err = await errorOf(
      asTeacher((tx) =>
        teacher.saveQuestion(tx, id, {
          category: null,
          prompt: "옷 색을 바꾸어 비교해 보세요.",
          imagePath: null,
          scene: s as never,
          examples: [{ concept_ids: ["color", "contrast"], marks: [], explanation: "한 사람만 빨간 옷이라 눈에 띈다." }],
        }),
      ),
    );
    return { id, err };
  }

  it("이미지와 옷 영역(1~15개, 내 파일만)을 확인해 저장한다", async () => {
    expect((await imageQuestion({ ...scene, regions: [] })).err).toBe("invalid_scene");
    expect((await imageQuestion({ ...scene, regions: [{ name: " ", mask_path: MASK1 }] })).err).toBe("invalid_scene");
    expect((await imageQuestion({ ...scene, regions: [{ name: "상의", mask_path: PHOTO }] })).err).toBe("invalid_scene");
    expect(
      (await imageQuestion({ ...scene, image_path: `${B}/11111111-2222-4333-8444-aaaaaaaaaaaa.jpg` })).err,
    ).toBe("invalid_scene");
    const { id, err } = await imageQuestion({ ...scene, extra: "x" });
    expect(err).toBe("(no error)");
    expect((await asTeacher((tx) => teacher.getQuestion(tx, id)))!.scene).toEqual(scene);
  });

  it("학생은 옷마다 색 또는 원래 색(null)을 골라 제출한다", async () => {
    const { id } = await imageQuestion(scene);
    await asStudent((tx) => student.enter(tx, "10303", "최하늘"));
    const s = await asStudent((tx) => student.startRound(tx, "10303", "최하늘"));
    expect(s.round!.items[0].question!.scene).toEqual(scene);
    const send = (final: unknown, candidates: unknown[] = []) =>
      errorOf(
        asStudent((tx) =>
          student.submit(tx, "10303", "최하늘", {
            roundId: s.round!.id,
            questionId: id,
            conceptIds: ["color"],
            marks: [{ x: 0.5, y: 0.5 }],
            stageState: { final, candidates } as never,
            effectText: "빨간 상의가 눈에 띈다.",
          }),
        ),
      );
    expect(await send(BLUE5)).toBe("missing_final"); // 옷 수(2)와 다름
    expect(await send(["#ef4444", "red"])).toBe("missing_final");
    expect(await send(["#ef4444", null], [[null, "#2563eb", null]])).toBe("invalid_stage_state");
    expect(await send(["#ef4444", null], [["#ef4444", null]])).toBe("(no error)");
  });
});
