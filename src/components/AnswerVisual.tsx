"use client";
// 제출한 답의 그림: 사진 문항은 사진 위 표시, 의상 색 문항은 최종 무대 위 표시 + 바꾸기 전과 비교.
import { CompareSlider } from "./CompareSlider";
import { MarkCanvas, type Mark } from "./MarkCanvas";
import { Stage } from "./Stage";

export type Visual =
  | { kind: "photo"; url: string }
  | { kind: "color"; original: string[]; final: string[] };

export function AnswerVisual({ visual, marks, overlay = [] }: { visual: Visual; marks: Mark[]; overlay?: Mark[] }) {
  if (visual.kind === "photo") {
    return <MarkCanvas src={visual.url} alt="내 표시와 예시 표시" variant="circle" marks={marks} overlay={overlay} />;
  }
  return (
    <div className="space-y-3">
      <MarkCanvas alt="최종 선택한 무대와 표시" variant="circle" marks={marks} overlay={overlay}>
        <Stage colors={visual.final} label="최종 선택한 무대" />
      </MarkCanvas>
      <div>
        <p className="mb-1 text-sm text-zinc-600">기준선을 밀어 바꾸기 전과 비교</p>
        <CompareSlider before={<Stage colors={visual.original} label="바꾸기 전" />} after={<Stage colors={visual.final} label="바꾼 뒤" />} />
      </div>
    </div>
  );
}
