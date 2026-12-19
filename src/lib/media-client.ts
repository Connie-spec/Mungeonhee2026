// 브라우저에서 GIF·MP4 다루기: 대표 장면(정지 사진) 뽑기, 크기 확인
import { MAX_ORIGINAL_BYTES, resizeImage } from "./resize-image";

export const MAX_MEDIA_BYTES = 4 * 1024 * 1024; // GIF·MP4는 줄이지 않고 그대로 올린다
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,video/mp4";

export type FileKind = "photo" | "gif" | "mp4";

export function fileKind(file: File): FileKind | null {
  if (PHOTO_TYPES.includes(file.type)) return "photo";
  if (file.type === "image/gif") return "gif";
  if (file.type === "video/mp4") return "mp4";
  return null;
}

/** 올리기 전에 크기를 확인한다. 문제가 있으면 안내 문구 */
export function checkFile(file: File, kind: FileKind): string | null {
  if (kind === "photo") return file.size > MAX_ORIGINAL_BYTES ? "10MB 이하의 사진을 골라 주세요." : null;
  if (file.size > MAX_MEDIA_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    return kind === "mp4"
      ? `영상이 ${mb}MB입니다. MP4는 4MB까지 올릴 수 있어요(약 10~20초). 긴 영상은 유튜브에 올려 링크로 넣어 주세요.`
      : `GIF가 ${mb}MB입니다. GIF는 4MB까지 올릴 수 있어요.`;
  }
  return null;
}

const MAX_SIDE = 1600;

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(new File([b], "scene.jpg", { type: "image/jpeg" })) : reject(new Error("capture_failed"))),
      "image/jpeg",
      0.85,
    ),
  );
}

/** 재생 중인 영상의 지금 장면을 사진으로 */
export function captureVideoFrame(video: HTMLVideoElement): Promise<File> {
  const w0 = video.videoWidth;
  const h0 = video.videoHeight;
  if (!w0 || !h0) return Promise.reject(new Error("video_not_ready"));
  const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w0 * scale);
  canvas.height = Math.round(h0 * scale);
  canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvasToJpeg(canvas);
}

/** MP4 파일의 앞부분(0.1초) 장면을 사진으로 */
function firstVideoFrame(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const done = (fn: () => void) => {
      URL.revokeObjectURL(url);
      fn();
    };
    video.onloadeddata = () => {
      video.currentTime = Math.min(0.1, (video.duration || 1) / 2);
    };
    video.onseeked = () => captureVideoFrame(video).then((f) => done(() => resolve(f)), (e) => done(() => reject(e)));
    video.onerror = () => done(() => reject(new Error("video_unreadable")));
    video.src = url;
  });
}

/** 파일의 대표 장면(JPEG). 사진은 줄이고, GIF는 첫 장면, MP4는 맨 앞 장면 */
export async function stillFromFile(file: File, kind: FileKind): Promise<File> {
  if (kind === "mp4") return firstVideoFrame(file);
  return new File([await resizeImage(file)], "scene.jpg", { type: "image/jpeg" });
}
