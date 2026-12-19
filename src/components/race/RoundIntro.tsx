"use client";
// 새 판을 시작할 때 한 번: 선택한 캐릭터의 출발 장면(GO!)을 보여 준다.
import { useEffect, useState } from "react";
import { RaceOverlay, RaceVideo, type Character } from "./RaceVideo";

const key = (roundId: string) => `race-intro:${roundId}`;

export function RoundIntro({ roundId, character }: { roundId: string; character: Character }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(key(roundId))) return;
    } catch {
      return;
    }
    // 화면이 그려진 뒤에 띄운다
    const t = setTimeout(() => {
      // 실제로 띄울 때 봤음을 기록한다 (개발 모드에서 두 번 실행돼도 한 번은 뜨게)
      try {
        localStorage.setItem(key(roundId), "1");
      } catch {}
      setShow(true);
    }, 0);
    return () => clearTimeout(t);
  }, [roundId]);

  if (!show) return null;
  const close = () => setShow(false);
  return (
    <RaceOverlay label="출발 장면">
      <RaceVideo character={character} part="start" label="출발! 경주 시작 장면" onEnd={close} />
      <div className="mt-3 flex justify-center">
        <button type="button" onClick={close} className="rounded-full bg-white/15 px-4 py-1.5 text-sm text-white hover:bg-white/25">
          건너뛰기
        </button>
      </div>
    </RaceOverlay>
  );
}
