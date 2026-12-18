"use client";
import { useEffect } from "react";
import { playStartSoundIfPending } from "@/lib/start-sound";

/** 방금 '들어가기'로 들어온 경우에만 시작 음성을 재생한다. 화면에는 아무것도 그리지 않는다. */
export function StartSound() {
  useEffect(() => {
    playStartSoundIfPending();
  }, []);
  return null;
}
