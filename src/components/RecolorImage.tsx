"use client";
// 이미지 무대: 교사가 올린 이미지 위에서 옷 색을 바꿔 보여 준다. onSelect 가 있으면 옷을 눌러 고를 수 있다.
import { useEffect, useRef, useState } from "react";
import { drawOutline, loadSceneAssets, regionAt, renderRecolor, type SceneAssets } from "@/lib/recolor";
import { imagePathUrl, type ImageScene, type SceneColors } from "@/lib/scene";

export function RecolorImage({
  scene,
  colors,
  selected = null,
  onSelect,
  label = "무대",
}: {
  scene: ImageScene;
  colors: SceneColors;
  selected?: number | null;
  onSelect?: (index: number) => void;
  label?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [assets, setAssets] = useState<SceneAssets | null>(null);
  const [failed, setFailed] = useState(false);
  const imageUrl = imagePathUrl(scene.image_path);
  const maskKey = scene.regions.map((r) => r.mask_path).join("|");

  useEffect(() => {
    let alive = true;
    loadSceneAssets(imageUrl, maskKey ? maskKey.split("|").map(imagePathUrl) : []).then(
      (a) => alive && setAssets(a),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [imageUrl, maskKey]);

  const colorKey = colors.join(",");
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!assets || !canvas) return;
    canvas.width = assets.width;
    canvas.height = assets.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.putImageData(renderRecolor(assets, colorKey.split(",").map((c) => c || null)), 0, 0);
    if (selected !== null && onSelect) drawOutline(ctx, assets, selected);
    // onSelect 가 바뀌는 것은 다시 그릴 이유가 아니다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, colorKey, selected]);

  function pick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!onSelect || !assets) return;
    const r = e.currentTarget.getBoundingClientRect();
    const i = regionAt(assets, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (i !== null) {
      e.stopPropagation();
      onSelect(i);
    }
  }

  if (failed) return <p className="p-4 text-center text-sm text-red-600">무대 그림을 불러오지 못했습니다. 새로고침해 주세요.</p>;
  return (
    <div className="relative">
      {!assets && (
        // eslint-disable-next-line @next/next/no-img-element -- 색 바꾸기 준비 중에 원래 그림을 먼저 보여 준다
        <img src={imageUrl} alt={label} className="block h-auto w-full" />
      )}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        onClick={pick}
        className={`block h-auto w-full ${assets ? "" : "hidden"} ${onSelect ? "cursor-pointer" : ""}`}
      />
    </div>
  );
}
