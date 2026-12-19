// 문항 사진 저장: 데이터베이스의 question_images 표 (연습 모드와 배포가 같다)
// 경로 모양은 <교사 id>/<사진 id>.<확장자>이고, 화면에서는 /api/images/<경로> 로 불러온다.
import { readFile } from "node:fs/promises";
import { join, normalize, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { appMode } from "./config";
import { getDatabase } from "./db";

// 사진은 브라우저에서 줄인 뒤의 크기, GIF·MP4는 원본 그대로의 크기 한도.
// 배포 서버가 한 번에 주고받을 수 있는 크기(약 4.5MB)보다 작아야 한다.
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
};

/** 저장 경로(교사 id/파일 이름)가 올바른 모양인지 */
export function isSafeImagePath(path: string) {
  return /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4)$/.test(path);
}

export async function saveImage(teacherId: string, bytes: Uint8Array, contentType: string): Promise<string> {
  const ext = IMAGE_TYPES[contentType];
  if (!ext) throw new Error("invalid_image_type");
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("image_too_large");
  const path = `${teacherId}/${randomUUID()}.${ext}`;
  const db = await getDatabase();
  await db.run({ role: "authenticated", uid: teacherId }, (tx) =>
    tx.query("insert into question_images (path, content_type, data) values ($1, $2, $3)", [path, contentType, Buffer.from(bytes)]),
  );
  return path;
}

export function imageUrl(path: string | null | undefined): string | null {
  return path ? `/api/images/${path}` : null;
}

export async function readImage(path: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  if (!isSafeImagePath(path)) return null;
  const db = await getDatabase();
  const [row] = await db.run({ role: "anon" }, (tx) =>
    tx.query<{ content_type: string; data: Uint8Array }>(
      "select content_type, data from question_images where path = $1",
      [path],
    ),
  );
  if (row) return { bytes: new Uint8Array(row.data), type: row.content_type };
  return appMode() === "practice" ? readOldLocalImage(path) : null;
}

/** 예전 연습 모드는 사진을 이 PC의 .local-data/uploads 폴더에 저장했다. 그 사진도 계속 보이게 한다. */
async function readOldLocalImage(path: string) {
  const root = join(process.cwd(), ".local-data", "uploads");
  const file = normalize(join(root, path));
  if (!file.startsWith(root + sep)) return null;
  try {
    const bytes = await readFile(file);
    const ext = path.split(".").pop()!;
    const type = Object.entries(IMAGE_TYPES).find(([, e]) => e === ext)![0];
    return { bytes: new Uint8Array(bytes), type };
  } catch {
    return null;
  }
}
