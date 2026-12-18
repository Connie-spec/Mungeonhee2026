"use server";

// 학생 화면의 동작들. 기억해 둔 수업 코드 + 식별값으로 student_* 함수를 부른다.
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
const fail = (e: unknown): Fail => {
  const code = dbErrorCode(e).split(":")[0];
  return { ok: false, code, message: messageFor(code) };
};

async function asStudent<T>(fn: (tx: Tx, s: StudentSession) => Promise<T>) {
  const session = await readSession();
  if (!session) redirect("/");
  const db = await getDatabase();
  return db.run({ role: "anon" }, (tx) => fn(tx, session));
}

// ---------------------------------------------------------------- 입장 / 나가기

export async function enterAction(_prev: Fail | null, form: FormData): Promise<Fail | null> {
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  const key = String(form.get("key") ?? "").trim();
  if (!code || !key) return { ok: false, code: "missing", message: "수업 코드와 학번을 모두 입력해 주세요." };
  if (code.length > 12) return { ok: false, code: "invalid_code", message: messageFor("invalid_code") };
  if (key.length > 40) return { ok: false, code: "key_too_long", message: messageFor("key_too_long") };

  try {
    const db = await getDatabase();
    await db.run({ role: "anon" }, (tx) => data.join(tx, code, key));
  } catch (e) {
    return fail(e);
  }
  (await cookies()).set(STUDENT_COOKIE, JSON.stringify({ code, key }), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  redirect("/learn");
}

export async function leaveAction() {
  (await cookies()).delete(STUDENT_COOKIE);
  redirect("/");
}

// ---------------------------------------------------------------- 캐릭터

export async function setCharacterAction(character: "girl" | "boy"): Promise<{ ok: true } | Fail> {
  if (character !== "girl" && character !== "boy") return fail(new Error("invalid_character"));
  try {
    await asStudent((tx, s) => data.setCharacter(tx, s.code, s.key, character));
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    return fail(e);
  }
  revalidatePath("/learn");
  return { ok: true };
}

// ---------------------------------------------------------------- 제출

export type SubmitInput = {
  questionId: string;
  versionId: string;
  conceptIds: string[];
  marks: data.Mark[];
  effectText: string;
};

export async function submitAction(
  input: SubmitInput,
): Promise<{ ok: true; progress: data.Progress; already: boolean } | Fail> {
  if (!UUID.test(String(input?.questionId)) || !UUID.test(String(input?.versionId))) {
    return fail(new Error("question_not_found"));
  }
  const clean = {
    questionId: input.questionId,
    versionId: input.versionId,
    conceptIds: (Array.isArray(input.conceptIds) ? input.conceptIds : []).map(String).slice(0, 10),
    marks: (Array.isArray(input.marks) ? input.marks : []).slice(0, 40).map((m) => ({ x: Number(m.x), y: Number(m.y) })),
    stageState: null,
    effectText: String(input.effectText ?? "").slice(0, 1000),
  };
  try {
    const p = await asStudent((tx, s) => data.submit(tx, s.code, s.key, clean));
    revalidatePath(`/learn/${input.questionId}`);
    revalidatePath("/learn");
    const { already_submitted, ...progress } = p;
    return { ok: true, progress, already: already_submitted };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    return fail(e);
  }
}

export async function selfCheckAction(questionId: string, v: data.SelfCheck): Promise<{ ok: true } | Fail> {
  if (!UUID.test(String(questionId))) return fail(new Error("question_not_found"));
  try {
    await asStudent((tx, s) => data.selfCheck(tx, s.code, s.key, questionId, v));
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    return fail(e);
  }
  revalidatePath(`/learn/${questionId}`);
  return { ok: true };
}
