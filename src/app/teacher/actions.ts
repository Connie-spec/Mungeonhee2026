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
import { messageFor } from "@/lib/labels";
import { imageUrl, isSafeImagePath, saveImage } from "@/lib/storage";
import type { Scene } from "@/lib/scene";
import { youtubeThumbnailUrls } from "@/lib/youtube";
import * as data from "@/lib/teacher/data";

export type ActionResult = { ok: true } | { ok: false; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
// ---------------------------------------------------------------- 문항 은행

export async function createQuestionAction(type: data.QuestionType) {
  if (type !== "photo" && type !== "color") throw new Error("invalid_type");
  const id = await asTeacher((tx) => data.createQuestion(tx, type));
  redirect(`/teacher/questions/${id}`);
}

/**
 * 여러 장 한꺼번에: 파일 하나마다 사진·영상 문항 초안(작성 중)을 하나씩 만든다.
 * file 은 대표 장면 사진. GIF·MP4는 먼저 uploadImageAction 으로 올리고 그 경로를 media 로 함께 보낸다.
 */
export async function createPhotoDraftAction(form: FormData): Promise<ActionResult> {
  const uid = await requireTeacher();
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, message: "사진을 골라 주세요." };
  const mediaPath = String(form.get("mediaPath") ?? "");
  const kind = mediaPath.split(".").pop();
  const media: data.Media | null =
    mediaPath && isSafeImagePath(mediaPath) && (kind === "gif" || kind === "mp4") && mediaPath.startsWith(uid + "/")
      ? { kind, path: mediaPath }
      : null;
  if (mediaPath && !media) return { ok: false, message: messageFor("invalid_media") };
  const r = await attempt(async () => {
    const path = await saveImage(uid, new Uint8Array(await file.arrayBuffer()), file.type);
    await asTeacher((tx) => data.createQuestion(tx, "photo", path, media));
  });
  revalidatePath("/teacher");
  return r;
}

export type SaveQuestionInput = {
  category: data.Category | null;
  prompt: string;
  imagePath: string | null;
  scene: Scene | null;
  media: data.Media | null;
  examples: data.Example[];
};

function cleanScene(s: unknown): Scene | null {
  if (!s || typeof s !== "object") return null;
  const v = s as Record<string, unknown>;
  if (v.kind === "image") {
    const regions = Array.isArray(v.regions) ? v.regions.slice(0, 20) : [];
    return {
      kind: "image",
      image_path: String(v.image_path ?? ""),
      regions: regions.map((r) => {
        const x = (r ?? {}) as Record<string, unknown>;
        return { name: String(x.name ?? "").slice(0, 60), mask_path: String(x.mask_path ?? "") };
      }),
    };
  }
  return Array.isArray(v.colors) ? { colors: v.colors.slice(0, 5).map(String) } : null;
}

function cleanMedia(m: unknown): data.Media | null {
  if (!m || typeof m !== "object") return null;
  const v = m as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.floor(x) : null);
  if (v.kind === "gif" || v.kind === "mp4") return { kind: v.kind, path: String(v.path ?? "") };
  if (v.kind === "youtube") return { kind: "youtube", id: String(v.id ?? ""), start: num(v.start), end: num(v.end) };
  return null;
}

export async function saveQuestionAction(questionId: string, input: SaveQuestionInput): Promise<ActionResult> {
  assertUuid(questionId);
  // 모양만 정리하고, 내용 확인은 데이터베이스 함수(save_bank_question)가 한다
  const clean: SaveQuestionInput = {
    category: input.category === "art" || input.category === "daily" ? input.category : null,
    prompt: String(input.prompt ?? "").slice(0, 500),
    imagePath: input.imagePath ? String(input.imagePath) : null,
    scene: cleanScene(input.scene),
    media: cleanMedia(input.media),
    examples: (Array.isArray(input.examples) ? input.examples : []).slice(0, 10).map((e) => ({
      concept_ids: Array.isArray(e.concept_ids) ? e.concept_ids.map(String).slice(0, 10) : [],
      marks: Array.isArray(e.marks) ? e.marks.slice(0, 30).map((m) => ({ x: Number(m.x), y: Number(m.y) })) : [],
      explanation: String(e.explanation ?? "").slice(0, 500),
    })),
  };
  const r = await attempt(() => asTeacher((tx) => data.saveQuestion(tx, questionId, clean)));
  revalidatePath("/teacher");
  revalidatePath(`/teacher/questions/${questionId}`);
  return r;
}

export async function setHiddenAction(questionId: string, hidden: boolean): Promise<ActionResult> {
  assertUuid(questionId);
  const r = await attempt(() => asTeacher((tx) => data.setHidden(tx, questionId, !!hidden)));
  revalidatePath("/teacher");
  revalidatePath(`/teacher/questions/${questionId}`);
  return r;
}

export async function deleteQuestionAction(questionId: string): Promise<ActionResult> {
  assertUuid(questionId);
  const r = await attempt(() => asTeacher((tx) => data.deleteQuestion(tx, questionId)));
  if (!r.ok) return r;
  revalidatePath("/teacher");
  redirect("/teacher");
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

/** 유튜브 미리보기 그림을 가져와 대표 장면 사진으로 저장한다 */
export async function youtubeThumbnailAction(
  videoId: string,
): Promise<{ ok: true; path: string; url: string } | { ok: false; message: string }> {
  const uid = await requireTeacher();
  if (typeof videoId !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return { ok: false, message: messageFor("youtube_invalid") };
  for (const url of youtubeThumbnailUrls(videoId)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !type.startsWith("image/jpeg")) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength < 2000) continue; // 그림이 없을 때 오는 작은 회색 그림
      const path = await saveImage(uid, bytes, "image/jpeg");
      return { ok: true, path, url: imageUrl(path)! };
    } catch {
      // 다음 크기로
    }
  }
  return { ok: false, message: messageFor("youtube_thumbnail_failed") };
}
