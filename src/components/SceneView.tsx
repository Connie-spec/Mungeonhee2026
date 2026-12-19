"use client";
// 의상 색 문항의 무대 하나: 팝콘 무대(Stage) 또는 이미지 무대(RecolorImage)
import { isImageScene, type Scene, type SceneColors } from "@/lib/scene";
import { RecolorImage } from "./RecolorImage";
import { Stage } from "./Stage";

export function SceneView({
  scene,
  colors,
  selected = null,
  onSelect,
  label,
}: {
  scene: Scene;
  colors: SceneColors;
  selected?: number | null;
  onSelect?: (index: number) => void;
  label?: string;
}) {
  if (isImageScene(scene)) {
    return <RecolorImage scene={scene} colors={colors} selected={selected} onSelect={onSelect} label={label} />;
  }
  return (
    <Stage
      colors={colors.map((c, i) => c ?? scene.colors[i] ?? "#2563eb")}
      selected={selected}
      onSelect={onSelect}
      label={label}
    />
  );
}
