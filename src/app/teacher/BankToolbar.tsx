"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { btn } from "@/components/ui";
import { MAX_ORIGINAL_BYTES, resizeImage } from "@/lib/resize-image";
import { createPhotoDraftAction, createQuestionAction } from "./actions";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function BankToolbar() {
  const router = useRouter();
  const [creating, startCreate] = useTransition();
  const [progress, setProgress] = useState<{ done: number; total: number; failed: string[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploading = !!progress && progress.done < progress.total;

  async function onFiles(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    const state = { done: 0, total: files.length, failed: [] as string[] };
    setProgress({ ...state });
    // 한 장씩 차례로 올린다(서버에 한꺼번에 몰리지 않게)
    for (const file of files) {
      try {
        if (!TYPES.includes(file.type) || file.size > MAX_ORIGINAL_BYTES) throw new Error("skip");
        const form = new FormData();
        form.append("file", new File([await resizeImage(file)], "photo.jpg", { type: "image/jpeg" }));
        const r = await createPhotoDraftAction(form);
        if (!r.ok) throw new Error(r.message);
      } catch {
        state.failed.push(file.name);
      }
      state.done += 1;
      setProgress({ ...state, failed: [...state.failed] });
    }
    if (fileRef.current) fileRef.current.value = "";
    router.refresh();
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btn.primary}
          disabled={creating || uploading}
          onClick={() => startCreate(() => createQuestionAction("photo"))}
        >
          + 사진 문항
        </button>
        <button
          type="button"
          className={btn.primary}
          disabled={creating || uploading}
          onClick={() => startCreate(() => createQuestionAction("color"))}
        >
          + 의상 색 문항
        </button>
        <label className={`${btn.secondary} cursor-pointer ${uploading ? "pointer-events-none opacity-50" : ""}`}>
          사진 여러 장 한꺼번에 올리기
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => onFiles(e.target.files)}
          />
        </label>
      </div>
      <p className="text-xs text-zinc-500">
        여러 장을 올리면 사진 한 장마다 &lsquo;작성 중&rsquo; 문항이 하나씩 생깁니다. 질문과 예시 답변을 채워 저장하면 학생에게 나갑니다.
      </p>
      {progress && (
        <p role="status" className={`text-sm ${progress.failed.length ? "text-red-600" : "text-zinc-700"}`}>
          {uploading
            ? `사진 올리는 중… ${progress.done} / ${progress.total}`
            : `사진 ${progress.total - progress.failed.length}장으로 문항 초안을 만들었습니다.`}
          {progress.failed.length > 0 &&
            ` 올리지 못한 사진(JPG·PNG·WEBP, 10MB 이하만 가능): ${progress.failed.join(", ")}`}
        </p>
      )}
    </div>
  );
}
