"use client";
// 한 판을 완주했을 때 한 번: (약 4초)
//  1) 경주 영상 뒷부분(골인 지점 통과)이 나오며, 학습 목표가 적힌 현수막이 골인 지점 위로 내려온다
//  2) 골인하면 '완주!'가 찍히고 잠깐 머문다
//  3) "한 번 더 학습하시겠습니까?" — [한 번 더!] [그만할래요]
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { RaceOverlay, RaceVideo, SPLIT, type Character } from "./RaceVideo";

const key = (roundId: string) => `race-finish:${roundId}`;
const HOLD_MS = 2000;

type Phase = "hidden" | "video" | "hold" | "ask";

export function FinishCelebration({
  roundId,
  character,
  goals,
  again,
}: {
  roundId: string;
  character: Character;
  goals: string[];
  /** '한 번 더!' 단추 (새 판을 받는 폼) */
  again: ReactNode;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("hidden");
  const [bannerDown, setBannerDown] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(key(roundId))) return;
    } catch {
      return;
    }
    const t = setTimeout(() => {
      // 실제로 띄울 때 봤음을 기록한다 (개발 모드에서 두 번 실행돼도 한 번은 뜨게)
      try {
        localStorage.setItem(key(roundId), "1");
      } catch {}
      setPhase("video");
    }, 0);
    return () => clearTimeout(t);
  }, [roundId]);

  useEffect(() => {
    if (phase !== "hold") return;
    const t = setTimeout(() => setPhase("ask"), HOLD_MS);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "hidden") return null;
  const stamped = phase === "hold" || phase === "ask";

  return (
    <RaceOverlay label="완주 장면">
      <RaceVideo
        character={character}
        part="finish"
        label="골인 지점을 통과하는 장면"
        onTime={(t) => {
          if (t >= SPLIT + 0.15 && !bannerDown) setBannerDown(true);
        }}
        onEnd={() => {
          setBannerDown(true);
          setPhase((p) => (p === "video" ? "hold" : p));
        }}
      >
        {/* 학습 목표 현수막 */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 flex justify-center px-[6%] transition-transform duration-700 ease-out motion-reduce:transition-none ${
            bannerDown ? "translate-y-[6%]" : "-translate-y-full"
          }`}
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-b-xl bg-white/95 shadow-xl">
            <div
              aria-hidden
              className="h-2.5 sm:h-3.5"
              style={{ background: "repeating-conic-gradient(#18181b 0 25%, #fff 0 50%) 0 0 / 14px 14px" }}
            />
            <div className="px-3 py-1.5 sm:px-5 sm:py-3">
              <p className="text-center text-[11px] font-bold text-amber-700 sm:text-base">🏁 학습 목표 골인 지점</p>
              <ol className="mt-0.5 space-y-0.5 text-[10px] leading-snug text-zinc-800 sm:mt-1.5 sm:text-sm">
                {goals.map((g, i) => (
                  <li key={g} className="flex gap-1">
                    <span className="font-bold text-amber-600">{i + 1}.</span>
                    <span>{g}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
        {/* 완주! 도장 */}
        <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-[8%]">
          <p
            className={`rounded-2xl bg-amber-500 px-6 py-2 text-3xl font-black text-white shadow-2xl ring-4 ring-white transition duration-300 ease-out motion-reduce:transition-none sm:text-5xl ${
              stamped ? "scale-100 opacity-100" : "scale-150 opacity-0"
            }`}
          >
            완주!
          </p>
        </div>
      </RaceVideo>

      <div className="mt-4 min-h-28 text-center">
        {phase === "ask" ? (
          <div className="mx-auto max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <p className="text-lg font-bold">한 번 더 학습하시겠습니까?</p>
            <div className="mt-4 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-start">
              {again}
              <button
                type="button"
                onClick={() => {
                  setPhase("hidden");
                  router.replace("/learn", { scroll: false });
                }}
                className="rounded-lg border border-zinc-300 bg-white px-8 py-3 text-lg text-zinc-700 hover:bg-zinc-50"
              >
                그만할래요
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setBannerDown(true);
              setPhase("ask");
            }}
            className="rounded-full bg-white/15 px-4 py-1.5 text-sm text-white hover:bg-white/25"
          >
            건너뛰기
          </button>
        )}
      </div>
    </RaceOverlay>
  );
}
