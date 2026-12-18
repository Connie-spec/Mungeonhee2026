"use client";
import { useState, useTransition } from "react";
import { btn, card, input } from "@/components/ui";
import { expandRange, parseStudentKeys } from "@/lib/teacher/students";
import type { StudentRow } from "@/lib/teacher/data";
import { messageFor } from "@/lib/labels";
import { addStudentsAction, deleteStudentAction } from "../../actions";

const CHARACTER = { girl: "콘(CON)", boy: "팝(POP)" } as const;

export function StudentsPanel({ classId, students }: { classId: string; students: StudentRow[] }) {
  const [pasted, setPasted] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const pastedKeys = parseStudentKeys(pasted);
  const rangeKeys = from && to ? expandRange(from, to) : null;

  function add(keys: string[], after: () => void) {
    start(async () => {
      setNotice(null);
      const r = await addStudentsAction(classId, keys);
      if (!r.ok) return setNotice({ ok: false, text: r.message });
      setNotice({
        ok: true,
        text: `${r.added}명을 등록했습니다.${r.skipped > 0 ? ` 이미 있던 ${r.skipped}명은 건너뛰었습니다.` : ""}`,
      });
      after();
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        학생은 공개된 수업의 코드와 자기 학번을 쓰면 자동으로 등록되어 들어옵니다. 미리 등록하지 않아도 됩니다. 아래 목록에서
        들어온 학생을 볼 수 있고, 원하면 미리 등록해 둘 수도 있습니다. 학번은 비밀번호가 아니므로, 다른 학생의 학번을 알면
        그 학생으로 들어갈 수 있습니다.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <section className={card}>
          <h2 className="font-semibold">목록 붙여넣기 (선택)</h2>
          <p className="mt-1 text-sm text-zinc-500">엑셀이나 나이스에서 학번 열을 복사해 붙여넣으세요. 한 줄에 한 명입니다.</p>
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={6}
            placeholder={"10301\n10302\n10303"}
            className={`${input} mt-2 font-mono`}
          />
          <button
            className={`${btn.primary} mt-2`}
            disabled={pending || pastedKeys.length === 0}
            onClick={() => add(pastedKeys, () => setPasted(""))}
          >
            {pastedKeys.length}명 등록
          </button>
        </section>

        <section className={card}>
          <h2 className="font-semibold">번호 범위로 만들기 (선택)</h2>
          <p className="mt-1 text-sm text-zinc-500">시작과 끝 번호를 적으면 사이 번호가 모두 만들어집니다. 결번은 아래 목록에서 지우세요.</p>
          <div className="mt-2 flex items-center gap-2">
            <input value={from} onChange={(e) => setFrom(e.target.value)} inputMode="numeric" placeholder="10301" className={`${input} font-mono`} aria-label="시작 번호" />
            <span className="shrink-0 text-zinc-500">부터</span>
            <input value={to} onChange={(e) => setTo(e.target.value)} inputMode="numeric" placeholder="10330" className={`${input} font-mono`} aria-label="끝 번호" />
            <span className="shrink-0 text-zinc-500">까지</span>
          </div>
          {from && to && !rangeKeys && <p className="mt-1 text-sm text-red-600">{messageFor("invalid_range")}</p>}
          <button
            className={`${btn.primary} mt-2`}
            disabled={pending || !rangeKeys}
            onClick={() => rangeKeys && add(rangeKeys, () => { setFrom(""); setTo(""); })}
          >
            {rangeKeys ? `${rangeKeys.length}명 등록` : "등록"}
          </button>
        </section>
      </div>

      {notice && (
        <p role="status" className={`text-sm ${notice.ok ? "text-green-700" : "text-red-600"}`}>
          {notice.text}
        </p>
      )}

      <section className={card}>
        <h2 className="font-semibold">들어온 학생 {students.length}명</h2>
        {students.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">아직 없습니다.</p>
        ) : (
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {students.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate font-mono font-semibold">{s.student_key}</div>
                  <div className="text-xs text-zinc-500">
                    {s.character ? CHARACTER[s.character] : "입장 전"}
                    {s.submitted > 0 && ` · 제출 ${s.submitted}`}
                  </div>
                </div>
                <button
                  className="text-sm text-zinc-400 hover:text-red-600"
                  disabled={pending}
                  aria-label={`${s.student_key} 지우기`}
                  onClick={() => {
                    const warn = s.submitted > 0 ? `\n이 학생이 제출한 답 ${s.submitted}개도 함께 지워집니다.` : "";
                    if (confirm(`${s.student_key} 학생을 지울까요?${warn}`)) {
                      start(async () => {
                        const r = await deleteStudentAction(classId, s.id);
                        if (!r.ok) setNotice({ ok: false, text: r.message });
                      });
                    }
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
