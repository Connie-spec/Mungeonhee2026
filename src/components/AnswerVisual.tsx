"use client";
// 제출한 답의 그림: 사진 문항은 사진 위 표시, 의상 색 문항은 최종 무대 위 표시 + 바꾸기 전과 비교.
import { sceneOriginal, type Scene, type SceneColors } from "@/lib/scene";
import type { Media } from "@/lib/student/data";
import { CompareSlider } from "./CompareSlider";
import { MediaPlayer } from "./MediaPlayer";
import { MarkCanvas, type Mark } from "./MarkCanvas";
import { SceneView } from "./SceneView";

export type Visual =
  | { kind: "photo"; url: string; media?: Media | null }
  | { kind: "color"; scene: Scene; final: SceneColors };

export function AnswerVisual({ visual, marks, overlay = [] }: { visual: Visual; marks: Mark[]; overlay?: Mark[] }) {
  if (visual.kind === "photo") {
    const mark = <MarkCanvas src={visual.url} alt="내 표시와 예시 표시" variant="circle" marks={marks} overlay={overlay} />;
    if (!visual.media) return mark;
    // 교사 화면: 학생이 본 자료도 함께 (대표 장면 위 표시가 먼저)
    return (
      <div className="space-y-3">
        {mark}
        <details className="rounded-lg border border-zinc-200 p-2">
          <summary className="cursor-pointer text-sm text-zinc-600">학생이 본 자료 다시 보기</summary>
          <div className="mt-2">
            <MediaPlayer media={visual.media} title="학생이 본 자료" />
          </div>
        </details>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <MarkCanvas alt="최종 선택한 무대와 표시" variant="circle" marks={marks} overlay={overlay}>
        <SceneView scene={visual.scene} colors={visual.final} label="최종 선택한 무대" />
      </MarkCanvas>
      <div>
        <p className="mb-1 text-sm text-zinc-600">기준선을 밀어 바꾸기 전과 비교</p>
        <CompareSlider
          before={<SceneView scene={visual.scene} colors={sceneOriginal(visual.scene)} label="바꾸기 전" />}
          after={<SceneView scene={visual.scene} colors={visual.final} label="바꾼 뒤" />}
        />
      </div>
    </div>
  );
}
