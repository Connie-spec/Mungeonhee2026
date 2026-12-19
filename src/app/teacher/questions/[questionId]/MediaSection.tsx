"use client";
// 사진·영상 문항의 자료 고르기: 사진 / GIF / MP4 / 유튜브, 그리고 근거를 표시할 대표 장면
import { useRef, useState } from "react";
import { MediaPlayer } from "@/components/MediaPlayer";
import { btn, card, input } from "@/components/ui";
import { MEDIA_LABEL } from "@/lib/labels";
import { captureVideoFrame, checkFile, fileKind, stillFromFile, type FileKind } from "@/lib/media-client";
import type { Media } from "@/lib/teacher/data";
import { formatTime, parseTime, parseYoutube } from "@/lib/youtube";
import { uploadImageAction, youtubeThumbnailAction } from "../../actions";

export type Source = "photo" | "gif" | "mp4" | "youtube";
type Still = { path: string | null; url: string | null };

const HELP: Record<Source, string> = {
  photo: "JPG, PNG, WEBP · 10MB 이하. 큰 사진은 자동으로 줄여서 올립니다.",
  gif: "GIF · 4MB 이하. 움직임은 그대로 두고, 첫 장면을 대표 장면으로 정합니다.",
  mp4: "MP4 · 4MB 이하(약 10~20초). 영상을 멈추고 원하는 장면을 대표 장면으로 고를 수 있습니다. 긴 영상은 유튜브 링크를 쓰세요.",
  youtube: "유튜브 영상 주소를 붙여 넣으세요. 시작·끝 시간을 정하면 학생은 그 구간만 봅니다.",
};

export function MediaSection({
  source,
  onSource,
  media,
  onMedia,
  still,
  onStill,
  confirmChange,
  busy,
  onBusy,
  onError,
}: {
  source: Source;
  onSource: (s: Source) => void;
  media: Media | null;
  onMedia: (m: Media | null) => void;
  still: Still;
  /** 대표 장면이 바뀌었을 때 (부모가 예시 답변의 근거 표시를 지운다) */
  onStill: (s: Still) => void;
  /** 대표 장면을 바꾸기 전에 확인한다. false면 취소 */
  confirmChange: () => boolean;
  busy: boolean;
  onBusy: (b: boolean) => void;
  onError: (text: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const stillRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [link, setLink] = useState(media?.kind === "youtube" ? `https://youtu.be/${media.id}` : "");
  const [startText, setStartText] = useState(media?.kind === "youtube" ? formatTime(media.start) : "");
  const [endText, setEndText] = useState(media?.kind === "youtube" ? formatTime(media.end) : "");

  async function uploadStill(file: File) {
    const form = new FormData();
    form.append("file", file);
    const r = await uploadImageAction(form);
    if (!r.ok) throw new Error(r.message);
    return { path: r.path, url: r.url };
  }

  async function run(job: () => Promise<void>) {
    onError(null);
    onBusy(true);
    try {
      await job();
    } catch (e) {
      onError(e instanceof Error && e.message.length > 12 ? e.message : "파일을 읽지 못했습니다. 다른 파일을 골라 주세요.");
    } finally {
      onBusy(false);
      if (fileRef.current) fileRef.current.value = "";
      if (stillRef.current) stillRef.current.value = "";
    }
  }

  /** 자료 파일(사진·GIF·MP4) 올리기: 자료와 대표 장면을 함께 바꾼다 */
  function onMainFile(file: File | undefined) {
    if (!file) return;
    const kind = fileKind(file);
    const want: FileKind = source === "youtube" ? "photo" : source;
    if (kind !== want) {
      onError(`${MEDIA_LABEL[want]} 파일을 골라 주세요.`);
      return;
    }
    const problem = checkFile(file, kind);
    if (problem) return onError(problem);
    if (!confirmChange()) return; // 확인 창에서 취소
    void run(async () => {
      const scene = await stillFromFile(file, kind);
      let next: Media | null = null;
      if (kind !== "photo") {
        const form = new FormData();
        form.append("file", file);
        const r = await uploadImageAction(form);
        if (!r.ok) throw new Error(r.message);
        next = { kind, path: r.path };
      }
      const s = await uploadStill(scene);
      onMedia(next);
      onStill(s);
    });
  }

  /** 대표 장면만 다른 사진으로 */
  function onStillFile(file: File | undefined) {
    if (!file) return;
    if (fileKind(file) !== "photo") return onError("대표 장면은 JPG, PNG, WEBP 사진으로 올려 주세요.");
    const problem = checkFile(file, "photo");
    if (problem) return onError(problem);
    if (!confirmChange()) return;
    void run(async () => {
      onStill(await uploadStill(await stillFromFile(file, "photo")));
    });
  }

  function captureNow() {
    const v = videoRef.current;
    if (!v) return;
    if (!confirmChange()) return;
    void run(async () => {
      onStill(await uploadStill(await captureVideoFrame(v)));
    });
  }

  function applyYoutube(nextLink = link, nextStart = startText, nextEnd = endText) {
    if (!nextLink.trim()) {
      onMedia(null);
      return null;
    }
    const parsed = parseYoutube(nextLink);
    if (!parsed) {
      onError("유튜브 링크를 알아볼 수 없습니다. 영상 주소를 그대로 붙여 넣어 주세요.");
      return null;
    }
    const start = nextStart.trim() ? parseTime(nextStart) : parsed.start;
    const end = nextEnd.trim() ? parseTime(nextEnd) : null;
    if ((nextStart.trim() && start == null) || (nextEnd.trim() && end == null)) {
      onError("시간은 1:20처럼 '분:초'로 써 주세요.");
      return null;
    }
    if (end != null && end <= (start ?? 0)) {
      onError("끝 시간은 시작 시간보다 뒤여야 합니다.");
      return null;
    }
    onError(null);
    if (!nextStart.trim() && start != null) setStartText(formatTime(start));
    const m: Media = { kind: "youtube", id: parsed.id, start, end };
    onMedia(m);
    return m;
  }

  function useThumbnail() {
    const m = applyYoutube();
    if (!m || m.kind !== "youtube") return;
    if (!confirmChange()) return;
    void run(async () => {
      const r = await youtubeThumbnailAction(m.id);
      if (!r.ok) throw new Error(r.message);
      onStill({ path: r.path, url: r.url });
    });
  }

  function pickSource(s: Source) {
    if (s === source) return;
    onError(null);
    onSource(s);
    if (s === "photo") onMedia(null);
    else if (media && media.kind !== s) onMedia(null);
    if (s === "youtube" && link) applyYoutube();
  }

  const hasMedia = source === "photo" || (media && media.kind === source);

  return (
    <section className={card}>
      <h2 className="font-semibold">자료</h2>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="자료 종류">
        {(["photo", "gif", "mp4", "youtube"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={source === s}
            disabled={busy}
            onClick={() => pickSource(s)}
            className={`rounded-lg border px-4 py-2 ${source === s ? "border-amber-500 bg-amber-50 font-semibold" : "border-zinc-300"}`}
          >
            {MEDIA_LABEL[s]}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-zinc-500">{HELP[source]}</p>

      {source === "youtube" ? (
        <div className="mt-3 space-y-2">
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onBlur={() => applyYoutube()}
            placeholder="예: https://www.youtube.com/watch?v=…"
            className={input}
            aria-label="유튜브 링크"
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1 whitespace-nowrap">
              시작
              <input
                value={startText}
                onChange={(e) => setStartText(e.target.value)}
                onBlur={() => applyYoutube()}
                placeholder="0:00"
                className={`${input} w-24`}
                aria-label="시작 시간"
              />
            </label>
            <label className="flex items-center gap-1 whitespace-nowrap">
              끝
              <input
                value={endText}
                onChange={(e) => setEndText(e.target.value)}
                onBlur={() => applyYoutube()}
                placeholder="끝까지"
                className={`${input} w-24`}
                aria-label="끝 시간"
              />
            </label>
            <span className="text-zinc-500">분:초 (비우면 처음부터·끝까지)</span>
          </div>
          {media?.kind === "youtube" && <MediaPlayer media={media} title="유튜브 미리보기" />}
        </div>
      ) : (
        <>
          {source !== "photo" && media && media.kind === source && (
            <div className="mt-3">
              {source === "mp4" ? (
                <video
                  ref={videoRef}
                  src={`/api/images/${media.path}`}
                  controls
                  playsInline
                  preload="auto"
                  className="w-full rounded-lg border border-zinc-200 bg-black"
                  aria-label="올린 영상"
                />
              ) : (
                <MediaPlayer media={media} title="올린 GIF" />
              )}
            </div>
          )}
          <label className={`${btn.secondary} mt-3 cursor-pointer`}>
            {busy ? "올리는 중…" : hasMedia && (source === "photo" ? still.url : true) ? `${MEDIA_LABEL[source]} 바꾸기` : `${MEDIA_LABEL[source]} 올리기`}
            <input
              ref={fileRef}
              type="file"
              accept={source === "photo" ? "image/jpeg,image/png,image/webp" : source === "gif" ? "image/gif" : "video/mp4"}
              className="sr-only"
              disabled={busy}
              onChange={(e) => onMainFile(e.target.files?.[0])}
            />
          </label>
        </>
      )}

      {source !== "photo" && (
        <div className="mt-4 border-t border-zinc-100 pt-3">
          <h3 className="font-medium">대표 장면</h3>
          <p className="text-sm text-zinc-500">학생과 선생님은 이 정지 장면 위에 빨간 동그라미로 근거를 표시합니다.</p>
          {still.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- 업로드한 대표 장면 미리보기
            <img src={still.url} alt="대표 장면" className="mt-2 max-h-72 rounded-lg border border-zinc-200" />
          ) : (
            <p className="mt-2 rounded-lg bg-zinc-50 p-4 text-center text-sm text-zinc-500">아직 대표 장면이 없습니다.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {source === "mp4" && media?.kind === "mp4" && (
              <button type="button" className={btn.small} disabled={busy} onClick={captureNow}>
                지금 멈춘 장면을 대표 장면으로
              </button>
            )}
            {source === "youtube" && (
              <button type="button" className={btn.small} disabled={busy || !link.trim()} onClick={useThumbnail}>
                유튜브 미리보기 그림 쓰기
              </button>
            )}
            <label className={`${btn.small} cursor-pointer`}>
              {source === "youtube" ? "캡처한 사진 올리기" : "다른 사진으로 바꾸기"}
              <input
                ref={stillRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy}
                onChange={(e) => onStillFile(e.target.files?.[0])}
              />
            </label>
          </div>
        </div>
      )}

      {source === "photo" && still.url && (
        // eslint-disable-next-line @next/next/no-img-element -- 업로드한 사진 미리보기
        <img src={still.url} alt="문항 사진" className="mt-3 max-h-80 rounded-lg border border-zinc-200" />
      )}
    </section>
  );
}
