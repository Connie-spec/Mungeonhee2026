"use client";
// 학습 화면 전체에 하나만 둔다: 주소를 보고 문항 화면이면 배경음악을 튼다
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { isBgmMuted, setBgmMuted, setOnQuestionPage, subscribeBgm } from "@/lib/race-audio";

export function BgmRoute() {
  const path = usePathname();
  useEffect(() => {
    setOnQuestionPage(/^\/learn\/[^/]+$/.test(path));
  }, [path]);
  useEffect(() => () => setOnQuestionPage(false), []);
  return null;
}

/** 머리줄의 배경음악 켜기/끄기 단추 */
export function BgmToggle() {
  const muted = useSyncExternalStore(subscribeBgm, isBgmMuted, () => false);
  return (
    <button
      type="button"
      onClick={() => setBgmMuted(!muted)}
      aria-pressed={!muted}
      aria-label={muted ? "배경음악 켜기" : "배경음악 끄기"}
      title={muted ? "배경음악 켜기" : "배경음악 끄기"}
      className="shrink-0 rounded-full px-1.5 py-1 text-lg leading-none hover:bg-amber-50"
    >
      <span aria-hidden>{muted ? "🔇" : "🔊"}</span>
    </button>
  );
}
