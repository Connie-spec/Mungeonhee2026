"use server";

// 교사 화면의 동작들. 모든 동작은 먼저 로그인을 확인하고,
// 교사 권한의 트랜잭션 안에서 실행되어 다른 교사의 수업에는 손댈 수 없다.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  PRACTICE_COOKIE,
  TEACHER_COOKIE,
  TEACHER_SESSION_DAYS,
  checkTeacherPassword,
  requireTeacher,
  teacherSessionToken,
} from "@/lib/auth";
import { appMode, teacherPassword } from "@/lib/config";
import { getDatabase, type Tx } from "@/lib/db";
import { dbErrorCode } from "@/lib/db/types";
import { messageFor, type SlotType } from "@/lib/labels";
import { imageUrl, saveImage } from "@/lib/storage";
import * as data from "@/lib/teacher/data";

export type ActionResult = { ok: true } | { ok: false; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLOT_TYPES: SlotType[] = ["art", "daily", "color", "layout"];

function assertUuid(...ids: string[]) {
  for (const id of ids) if (typeof id !== "string" || !UUID.test(id)) throw new Error("invalid_id");
}

async function asTeacher<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const uid = await requireTeacher();
  const db = await getDatabase();
  return db.run({ role: "authenticated", uid }, fn);
}

async function attempt(fn: () => Promise<void>): Promise<ActionResult> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    // redirect()는 오류처럼 던져지므로 그대로 넘긴다
    if (e && typeof e === "object" && "digest" in e) throw e;
    return { ok: false, message: messageFor(dbErrorCode(e)) };
  }
}

const classPath = (classId: string) => `/teacher/classes/${classId}`;

// ---------------------------------------------------------------- 로그인

export async function practiceLogin() {
  if (appMode() !== "practice") throw new Error("practice_mode_only");
  const store = await cookies();
  store.set(PRACTICE_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/teacher");
}

export async function passwordLogin(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  if (appMode() !== "server") throw new Error("server_mode_only");
  if (!teacherPassword()) return { ok: false, message: "아직 교사 비밀번호가 정해지지 않았습니다. Vercel 설정에 TEACHER_PASSWORD를 넣어 주세요." };
  const input = String(form.get("password") ?? "");
  if (!checkTeacherPassword(input)) {
    // 비밀번호를 빠르게 여러 번 넣어 보는 것을 늦춘다
    await new Promise((r) => setTimeout(r, 800));
    return { ok: false, message: "비밀번호가 맞지 않습니다." };
  }
  const store = await cookies();
  store.set(TEACHER_COOKIE, teacherSessionToken(teacherPassword()!), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: TEACHER_SESSION_DAYS * 24 * 60 * 60,
  });
  redirect("/teacher");
}

export async function logout() {
  const store = await cookies();
  store.delete(PRACTICE_COOKIE);
  store.delete(TEACHER_COOKIE);
  redirect("/teacher/login");
}

// ---------------------------------------------------------------- 수업

export async function createClassAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const title = String(form.get("title") ?? "").trim();
  if (!title) return { ok: false, message: "수업 이름을 입력해 주세요." };
  if (title.length > 100) return { ok: false, message: "수업 이름은 100자까지 쓸 수 있습니다." };
  let id = "";
  const r = await attempt(async () => {
    id = await asTeacher((tx) => data.createClass(tx, title));
  });
  if (!r.ok) return r;
  redirect(classPath(id));
}

export async function publishAction(classId: string): Promise<ActionResult> {
  assertUuid(classId);
  const r = await attempt(() => asTeacher((tx) => data.publishClass(tx, classId)));
  revalidatePath(classPath(classId));
  return r;
}

export async function unpublishAction(classId: string): Promise<ActionResult> {
  assertUuid(classId);
  const r = await attempt(() => asTeacher((tx) => data.unpublishClass(tx, classId)));
  revalidatePath(classPath(classId));
  return r;
}

// ---------------------------------------------------------------- 문항 칸

export async function addSlotAction(classId: string, lesson: 1 | 2, kind: "required" | "challenge", slotType: SlotType) {
  assertUuid(classId);
  if (![1, 2].includes(lesson) || !["required", "challenge"].includes(kind) || !SLOT_TYPES.includes(slotType)) {
    return { ok: false, message: "칸 종류를 다시 골라 주세요." } satisfies ActionResult;
  }
  const r = await attempt(async () => {
    await asTeacher((tx) => data.addSlot(tx, classId, lesson, kind, slotType));
  });
  revalidatePath(classPath(classId));
  return r;
}

export async function deleteSlotAction(classId: string, questionId: string): Promise<ActionResult> {
  assertUuid(classId, questionId);
  const r = await attempt(() => asTeacher((tx) => data.deleteSlot(tx, questionId)));
  revalidatePath(classPath(classId));
  return r;
}

export async function moveSlotAction(classId: string, questionId: string, direction: -1 | 1): Promise<ActionResult> {
  assertUuid(classId, questionId);
  const r = await attempt(() => asTeacher((tx) => data.moveSlot(tx, questionId, direction === -1 ? -1 : 1)));
  revalidatePath(classPath(classId));
  return r;
}

export type SaveQuestionInput = {
  slotType: SlotType;
  prompt: string;
  imagePath: string | null;
  examples: data.Example[];
};

export async function saveQuestionAction(classId: string, questionId: string, input: SaveQuestionInput): Promise<ActionResult> {
  assertUuid(classId, questionId);
  // 모양만 정리하고, 내용 확인은 데이터베이스 함수(save_question)가 한다
  const clean: SaveQuestionInput = {
    slotType: input.slotType,
    prompt: String(input.prompt ?? "").slice(0, 500),
    imagePath: input.imagePath ? String(input.imagePath) : null,
    examples: (Array.isArray(input.examples) ? input.examples : []).slice(0, 10).map((e) => ({
      concept_ids: Array.isArray(e.concept_ids) ? e.concept_ids.map(String).slice(0, 10) : [],
      marks: Array.isArray(e.marks)
        ? e.marks.slice(0, 30).map((m) => ({
            x: Number(m.x),
            y: Number(m.y),
            ...(m.panel === "before" || m.panel === "after" ? { panel: m.panel } : {}),
          }))
        : [],
      explanation: String(e.explanation ?? "").slice(0, 500),
    })),
  };
  const r = await attempt(async () => {
    await asTeacher((tx) => data.saveQuestion(tx, questionId, clean));
  });
  revalidatePath(classPath(classId));
  return r;
}

export async function uploadImageAction(
  form: FormData,
): Promise<{ ok: true; path: string; url: string } | { ok: false; message: string }> {
  const uid = await requireTeacher();
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, message: "사진을 골라 주세요." };
  try {
    const path = await saveImage(uid, new Uint8Array(await file.arrayBuffer()), file.type);
    return { ok: true, path, url: imageUrl(path)! };
  } catch (e) {
    return { ok: false, message: messageFor(dbErrorCode(e)) };
  }
}

// ---------------------------------------------------------------- 학생

export async function addStudentsAction(
  classId: string,
  keys: string[],
): Promise<{ ok: true; added: number; skipped: number } | { ok: false; message: string }> {
  assertUuid(classId);
  const list = (Array.isArray(keys) ? keys : []).map((k) => String(k).trim()).filter(Boolean).slice(0, 500);
  if (list.length === 0) return { ok: false, message: "등록할 식별값을 입력해 주세요." };
  let added = 0;
  const r = await attempt(async () => {
    added = await asTeacher((tx) => data.addStudents(tx, classId, list));
  });
  revalidatePath(classPath(classId));
  if (!r.ok) return r;
  return { ok: true, added, skipped: new Set(list).size - added };
}

export async function deleteStudentAction(classId: string, studentId: string): Promise<ActionResult> {
  assertUuid(classId, studentId);
  const r = await attempt(() => asTeacher((tx) => data.deleteStudent(tx, studentId)));
  revalidatePath(classPath(classId));
  return r;
}
