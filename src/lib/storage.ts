// 1차시 사진 저장
//  - 연습 모드: 이 PC의 .local-data/uploads 폴더
//  - 실제 모드: Supabase Storage의 question-images (교사 본인 폴더에만 올릴 수 있음)
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { appMode, supabaseUrl } from "./config";
import { createSupabaseServerClient } from "./supabase/server";

export const IMAGE_BUCKET = "question-images";
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 브라우저에서 줄인 뒤의 크기 한도
export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const LOCAL_ROOT = () => join(process.cwd(), ".local-data", "uploads");

/** 저장 경로(교사 id/파일 이름)가 올바른 모양인지 */
export function isSafeImagePath(path: string) {
  return /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path);
}

export async function saveImage(teacherId: string, bytes: Uint8Array, contentType: string): Promise<string> {
  const ext = IMAGE_TYPES[contentType];
  if (!ext) throw new Error("invalid_image_type");
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("image_too_large");
  const path = `${teacherId}/${randomUUID()}.${ext}`;

  if (appMode() === "practice") {
    const file = join(LOCAL_ROOT(), path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
    return path;
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error("image_upload_failed");
  return path;
}

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (appMode() === "practice") return `/api/local-images/${path}`;
  return `${supabaseUrl()}/storage/v1/object/public/${IMAGE_BUCKET}/${path}`;
}

/** 연습 모드 사진 읽기 (api/local-images 경로에서 사용) */
export async function readLocalImage(path: string): Promise<{ bytes: Buffer; type: string } | null> {
  if (appMode() !== "practice" || !isSafeImagePath(path)) return null;
  const root = LOCAL_ROOT();
  const file = normalize(join(root, path));
  if (!file.startsWith(root + sep)) return null;
  try {
    const bytes = await readFile(file);
    const ext = path.split(".").pop()!;
    const type = Object.entries(IMAGE_TYPES).find(([, e]) => e === ext)![0];
    return { bytes, type };
  } catch {
    return null;
  }
}
