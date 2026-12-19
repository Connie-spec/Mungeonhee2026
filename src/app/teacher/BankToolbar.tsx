"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { btn } from "@/components/ui";
import { MEDIA_ACCEPT, checkFile, fileKind, stillFromFile } from "@/lib/media-client";
import { createPhotoDraftAction, createQuestionAction, uploadImageAction } from "./actions";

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
        const kind = fileKind(file);
        if (!kind || checkFile(file, kind)) throw new Error("skip");
        const form = new FormData();
        form.append("file", await stillFromFile(file, kind));
        if (kind !== "photo") {
          // GIF·MP4는 그대로 올리고, 대표 장면(첫 장면)과 함께 문항을 만든다
          const up = new FormData();
          up.append("file", file);
          const m = await uploadImageAction(up);
          if (!m.ok) throw new Error(m.message);
          form.append("mediaPath", m.path);
        }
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
          + 사진·영상 문항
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
          사진·GIF·MP4 여러 개 한꺼번에 올리기
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={MEDIA_ACCEPT}
            className="sr-only"
            disabled={uploading}
            onChange={(e) => onFiles(e.target.files)}
          />
        </label>
      </div>
      <p className="text-xs text-zinc-500">
        여러 개를 올리면 파일 하나마다 &lsquo;작성 중&rsquo; 문항이 하나씩 생깁니다(GIF·MP4는 첫 장면이 대표 장면). 유튜브는 문항을 만든 뒤 편집 화면에서 링크를 넣습니다.
      </p>
      {progress && (
        <p role="status" className={`text-sm ${progress.failed.length ? "text-red-600" : "text-zinc-700"}`}>
          {uploading
            ? `올리는 중… ${progress.done} / ${progress.total}`
            : `파일 ${progress.total - progress.failed.length}개로 문항 초안을 만들었습니다.`}
          {progress.failed.length > 0 &&
            ` 올리지 못한 파일(사진 10MB, GIF·MP4 4MB 이하만 가능): ${progress.failed.join(", ")}`}
        </p>
      )}
    </div>
  );
}
