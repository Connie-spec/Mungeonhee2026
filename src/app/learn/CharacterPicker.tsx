"use client";
import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { btn } from "@/components/ui";
import { setCharacterAction } from "./actions";

// 왼쪽 팝(POP), 오른쪽 콘(CON). 휴대폰에서도 좌우 배치를 유지한다. (2026-12-18 선생님 요청으로 PRD 순서와 바꿈)
const CHARACTERS = [
  { id: "boy", name: "팝(POP)", src: "/characters/boy.png" },
  { id: "girl", name: "콘(CON)", src: "/characters/girl.png" },
] as const;

export function CharacterPicker({
  initial,
  startHref,
  startLabel,
}: {
  initial: "girl" | "boy" | null;
  startHref: string | null;
  startLabel: string;
}) {
  const [chosen, setChosen] = useState(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function choose(id: "girl" | "boy") {
    const before = chosen;
    setChosen(id);
    setError("");
    start(async () => {
      const r = await setCharacterAction(id);
      if (!r.ok) {
        setChosen(before);
        setError(r.message);
      }
    });
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-center font-semibold">함께 달릴 캐릭터를 골라 주세요</h2>
      <div className="mt-4 grid grid-cols-2 gap-3" role="radiogroup" aria-label="캐릭터">
        {CHARACTERS.map((c) => {
          const on = chosen === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(c.id)}
              className={`flex flex-col items-center rounded-2xl border-4 p-2 transition ${
                on ? "border-amber-500 bg-amber-50" : "border-transparent bg-zinc-50 hover:border-amber-200"
              }`}
            >
              <Image src={c.src} alt={c.name} width={240} height={240} priority className="h-auto w-full max-w-[200px]" />
              <span className={`mt-1 text-sm ${on ? "font-bold text-amber-800" : "text-zinc-600"}`}>{c.name}</span>
            </button>
          );
        })}
      </div>
      {error && <p className="mt-2 text-center text-sm text-red-600">{error}</p>}
      <div className="mt-4 text-center">
        {chosen && startHref ? (
          <Link href={startHref} className={`${btn.primary} px-8 py-3 text-lg ${pending ? "pointer-events-none opacity-50" : ""}`}>
            {startLabel}
          </Link>
        ) : chosen ? null : (
          <p className="text-sm text-zinc-500">캐릭터를 고르면 학습을 시작할 수 있습니다.</p>
        )}
      </div>
    </section>
  );
}
