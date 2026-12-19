"use client";
// 선택한 캐릭터의 경주 영상(4초: GO! → 달리기 → FINISH 1ST!)을 반으로 나눠 쓴다.
// - 시작: 0~2초 (GO!, 출발)
// - 완주: 2~4초 (골인 지점 통과)
// 화면 전체를 덮는 창으로 보여 주고, '건너뛰기'로 넘길 수 있다. 영상이 나오는 동안 배경음악은 멈춘다.
import { useEffect, useRef, type ReactNode } from "react";
import { holdForVideo } from "@/lib/race-audio";

export type Character = "girl" | "boy";
const SRC: Record<Character, string> = { boy: "/race/pop.mp4", girl: "/race/corn.mp4" };
export const SPLIT = 2.0;

export function RaceVideo({
  character,
  part,
  label,
  onEnd,
  onTime,
  children,
}: {
  character: Character;
  part: "start" | "finish";
  label: string;
  /** 영상 구간이 끝났을 때(또는 재생할 수 없을 때) */
  onEnd: () => void;
  /** 재생 위치(초)를 알려 준다 */
  onTime?: (t: number) => void;
  /** 영상 위에 겹쳐 그릴 것 */
  children?: ReactNode;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const endRef = useRef(onEnd);
  const timeRef = useRef(onTime);
  useEffect(() => {
    endRef.current = onEnd;
    timeRef.current = onTime;
  });

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const release = holdForVideo();
    const from = part === "start" ? 0 : SPLIT;
    const to = part === "start" ? SPLIT : Infinity;
    let done = false;
    let raf = 0;
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      v.pause();
      release();
      endRef.current();
    };
    const tick = () => {
      timeRef.current?.(v.currentTime);
      if (v.currentTime >= to) return finish();
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      v.currentTime = from;
      v.play()
        .catch(() => {
          // 소리 있는 재생이 막히면 소리 없이라도 보여 준다
          v.muted = true;
          return v.play();
        })
        .then(() => {
          raf = requestAnimationFrame(tick);
        })
        .catch(finish);
    };
    // 화면이 뒤에 있어 그리기가 느려져도 끝 지점을 놓치지 않게
    const onTimeUpdate = () => {
      if (v.currentTime >= to) finish();
    };
    v.addEventListener("timeupdate", onTimeUpdate);
    v.addEventListener("ended", finish);
    v.addEventListener("error", finish);
    if (v.readyState >= 1) start();
    else v.addEventListener("loadedmetadata", start, { once: true });
    // 영상이 어떤 이유로 멈춰도 6초 뒤에는 넘어간다
    const guard = setTimeout(finish, 6000);
    return () => {
      clearTimeout(guard);
      v.removeEventListener("timeupdate", onTimeUpdate);
      v.removeEventListener("ended", finish);
      v.removeEventListener("error", finish);
      v.removeEventListener("loadedmetadata", start);
      cancelAnimationFrame(raf);
      v.pause();
      release();
    };
  }, [part]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl">
      <video
        ref={ref}
        src={SRC[character]}
        playsInline
        preload="auto"
        aria-label={label}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {children}
    </div>
  );
}

/** 화면 전체를 덮는 어두운 바탕 */
export function RaceOverlay({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-zinc-950/85 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-4xl">{children}</div>
    </div>
  );
}
