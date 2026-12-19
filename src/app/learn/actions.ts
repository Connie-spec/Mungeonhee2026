"use server";

// 학생 화면의 동작들. 기억해 둔 학번 + 이름으로 student_* 함수를 부른다.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDatabase, type Tx } from "@/lib/db";
import { dbErrorCode } from "@/lib/db/types";
import { messageFor } from "@/lib/labels";
import * as data from "@/lib/student/data";
import { readSession, STUDENT_COOKIE, type StudentSession } from "@/lib/student/session";

type Fail = { ok: false; message: string; code: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX = /^#[0-9a-f]{6}$/;
const fail = (e: unknown): Fail => {
  const code = dbErrorCode(e).split(":")[0];
  return { ok: false, code, message: messageFor(code) };
};
// 학교 갤러리처럼 다른 누리집이 이 앱을 틀(iframe)에 넣어 보여 주면, 'lax' 쿠키는 브라우저가 보내 주지 않아
// 입장한 뒤 '학습 시작'을 눌러도 학생을 잊어버린다. 실제 사이트(https)에서는 틀 안에서도 쓰이는 쿠키로 둔다.
const embeddable = process.env.NODE_ENV === "production";
const STUDENT_COOKIE_OPTIONS = {
  httpOnly: true,
  path: "/",
  ...(embeddable ? { sameSite: "none" as const, secure: true, partitioned: true } : { sameSite: "lax" as const }),
};
const isRedirect = (e: unknown) => !!e && typeof e === "object" && "digest" in e;

async function asStudent<T>(fn: (tx: Tx, s: StudentSession) => Promise<T>) {
  const session = await readSession();
  if (!session) redirect("/");
  const db = await getDatabase();
  return db.run({ role: "anon" }, (tx) => fn(tx, session));
}

// ---------------------------------------------------------------- 입장 / 나가기

export async function enterAction(_prev: Fail | null, form: FormData): Promise<Fail | null> {
  const no = String(form.get("no") ?? "").trim();
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (!no) return { ok: false, code: "missing_no", message: messageFor("missing_no") };
  if (!name) return { ok: false, code: "missing_name", message: messageFor("missing_name") };
  if (no.length > 20) return { ok: false, code: "no_too_long", message: messageFor("no_too_long") };
  if (name.length > 20) return { ok: false, code: "name_too_long", message: messageFor("name_too_long") };

  try {
    const db = await getDatabase();
    await db.run({ role: "anon" }, (tx) => data.enter(tx, no, name));
  } catch (e) {
    return fail(e);
  }
  (await cookies()).set(STUDENT_COOKIE, JSON.stringify({ no, name }), { ...STUDENT_COOKIE_OPTIONS, maxAge: 60 * 60 * 24 * 180 });
  redirect("/learn");
}

export async function leaveAction() {
  // 넣을 때와 같은 설정으로 지워야 틀 안에서도 지워진다
  (await cookies()).set(STUDENT_COOKIE, "", { ...STUDENT_COOKIE_OPTIONS, maxAge: 0 });
  redirect("/");
}

// ---------------------------------------------------------------- 캐릭터

export async function setCharacterAction(character: "girl" | "boy"): Promise<{ ok: true } | Fail> {
  if (character !== "girl" && character !== "boy") return fail(new Error("invalid_character"));
  try {
    await asStudent((tx, s) => data.setCharacter(tx, s.no, s.name, character));
  } catch (e) {
    if (isRedirect(e)) throw e;
    return fail(e);
  }
  revalidatePath("/learn");
  return { ok: true };
}

// ---------------------------------------------------------------- 판 시작

/** 새 판(무작위 10문항)을 받고 첫 문항으로 간다. 끝나지 않은 판이 있으면 그 판으로 간다. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState가 앞 상태를 넘겨준다
export async function startRoundAction(_prev: Fail | null): Promise<Fail | null> {
  let first: string | null = null;
  try {
    const state = await asStudent((tx, s) => data.startRound(tx, s.no, s.name));
    first = data.nextItem(state)?.question_id ?? null;
  } catch (e) {
    if (isRedirect(e)) throw e;
    return fail(e);
  }
  revalidatePath("/learn");
  redirect(first ? `/learn/${first}` : "/learn");
}

// ---------------------------------------------------------------- 제출

export type SubmitInput = {
  roundId: string;
  questionId: string;
  conceptIds: string[];
  marks: data.Mark[];
  stageState: data.StageState | null;
  effectText: string;
};

// 팝콘 무대는 색 5개, 이미지 무대는 옷(15개까지)마다 색 또는 null(원래 색)
const cleanColors = (v: unknown) =>
  Array.isArray(v) ? v.slice(0, 15).map((c) => (c === null ? null : String(c).toLowerCase())) : [];

export async function submitAction(input: SubmitInput): Promise<{ ok: true; finished: boolean } | Fail> {
  if (!UUID.test(String(input?.roundId)) || !UUID.test(String(input?.questionId))) {
    return fail(new Error("question_not_found"));
  }
  const stage = input.stageState
    ? {
        final: cleanColors(input.stageState.final),
        candidates: (Array.isArray(input.stageState.candidates) ? input.stageState.candidates : []).slice(0, 5).map(cleanColors),
      }
    : null;
  if (stage && ![stage.final, ...stage.candidates].every((list) => list.every((c) => c === null || HEX.test(c)))) {
    return fail(new Error("invalid_stage_state"));
  }
  const clean = {
    roundId: input.roundId,
    questionId: input.questionId,
    conceptIds: (Array.isArray(input.conceptIds) ? input.conceptIds : []).map(String).slice(0, 10),
    marks: (Array.isArray(input.marks) ? input.marks : []).slice(0, 40).map((m) => ({ x: Number(m.x), y: Number(m.y) })),
    stageState: stage,
    effectText: String(input.effectText ?? "").slice(0, 1000),
  };
  try {
    const r = await asStudent((tx, s) => data.submit(tx, s.no, s.name, clean));
    revalidatePath(`/learn/${input.questionId}`);
    revalidatePath("/learn");
    return { ok: true, finished: r.finished };
  } catch (e) {
    if (isRedirect(e)) throw e;
    return fail(e);
  }
}

export async function selfCheckAction(roundId: string, questionId: string, v: data.SelfCheck): Promise<{ ok: true } | Fail> {
  if (!UUID.test(String(roundId)) || !UUID.test(String(questionId))) return fail(new Error("question_not_found"));
  try {
    await asStudent((tx, s) => data.selfCheck(tx, s.no, s.name, roundId, questionId, v));
  } catch (e) {
    if (isRedirect(e)) throw e;
    return fail(e);
  }
  revalidatePath(`/learn/${questionId}`);
  return { ok: true };
}
