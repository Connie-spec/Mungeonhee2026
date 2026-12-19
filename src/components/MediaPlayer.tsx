// 사진·영상 문항의 움직이는 자료(GIF, MP4, 유튜브)를 보여 준다. 사진 문항이면 아무것도 그리지 않는다.
import type { Media } from "@/lib/student/data";
import { formatTime, youtubeEmbedUrl, youtubeWatchUrl } from "@/lib/youtube";

export function MediaPlayer({ media, title = "문항 자료" }: { media: Media | null | undefined; title?: string }) {
  if (!media) return null;
  if (media.kind === "gif") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- 움직이는 GIF는 그대로 보여 준다
      <img src={`/api/images/${media.path}`} alt={title} className="mx-auto max-h-[60vh] w-auto max-w-full rounded-lg border border-zinc-200 bg-black/5" />
    );
  }
  if (media.kind !== "youtube") {
    return (
      <video
        src={`/api/images/${media.path}`}
        controls
        loop
        playsInline
        preload="metadata"
        aria-label={title}
        className="mx-auto max-h-[60vh] w-full rounded-lg border border-zinc-200 bg-black"
      />
    );
  }
  const range =
    media.start != null || media.end != null
      ? `${formatTime(media.start ?? 0)} ~ ${media.end != null ? formatTime(media.end) : "끝"}`
      : null;
  return (
    <div className="space-y-1">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-zinc-200 bg-black">
        <iframe
          src={youtubeEmbedUrl(media)}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      <p className="text-xs text-zinc-500">
        {range && <>보는 구간 {range} · </>}
        재생이 안 되면{" "}
        <a href={youtubeWatchUrl(media)} target="_blank" rel="noreferrer" className="underline">
          유튜브에서 열기
        </a>
      </p>
    </div>
  );
}
