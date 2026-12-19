"use client";
// 화면 아래에 잠깐 뜨는 알림 (외부 라이브러리 없음)
// - 아래에서 위로 0.3초 동안 올라오고, 정해진 시간 뒤 다시 내려가며 사라진다
// - 클릭을 받지 않아(pointer-events-none) 다른 조작을 막지 않는다
// - 연달아 띄워도 알림은 하나이고, 시간만 처음부터 다시 센다
import { useCallback, useEffect, useRef, useState } from "react";

export function useToast(durationMs = 2500) {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setVisible(true);
    timer.current = setTimeout(() => setVisible(false), durationMs);
  }, [durationMs]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { visible, show };
}

export function Toast({ visible, message, bottom = "6rem" }: { visible: boolean; message: string; bottom?: string }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
      style={{ bottom }}
    >
      {/* 화면 읽기 프로그램에는 뜰 때만 읽어 준다 */}
      <span role="status" aria-live="polite" className="sr-only">
        {visible ? message : ""}
      </span>
      <p
        aria-hidden
        className={`rounded-full bg-violet-700 px-5 py-2.5 font-semibold text-white shadow-lg transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${
          visible ? "translate-y-0 opacity-100" : "translate-y-[calc(100%+6rem)] opacity-0"
        }`}
      >
        {message}
      </p>
    </div>
  );
}
