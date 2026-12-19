"use client";
// 의상 색 문항의 이미지 무대 만들기: 이미지를 올리고, 옷마다 영역(가림판)을 정한다.
// 옷 영역은 AI로 누른 곳을 찾고(옷 안 누르기 / 옷 밖 누르기), 붓·지우개로 다듬는다.
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { btn, input } from "@/components/ui";
import { checkFile, stillFromFile } from "@/lib/media-client";
import { imagePathUrl, MAX_REGIONS, type ImageScene } from "@/lib/scene";
import { Segmenter, type Point } from "@/lib/segment";
import { uploadImageAction } from "../../actions";

type Region = {
  name: string;
  maskPath: string | null;
  mask: Uint8ClampedArray | null;
  dirty: boolean;
};
type Tool = "ai" | "ai-out" | "brush" | "erase";

export type ImageSceneHandle = {
  /** 바뀐 가림판을 올리고 저장할 무대를 돌려준다. 문제가 있으면 안내 문구를 던진다 */
  commit: () => Promise<ImageScene>;
};

const TINTS = [
  [239, 68, 68],
  [59, 130, 246],
  [34, 197, 94],
  [234, 179, 8],
  [168, 85, 247],
  [236, 72, 153],
  [20, 184, 166],
  [249, 115, 22],
  [99, 102, 241],
  [132, 204, 22],
  [14, 165, 233],
  [244, 63, 94],
  [16, 185, 129],
  [217, 70, 239],
  [245, 158, 11],
];
const tintCss = (i: number) => `rgb(${TINTS[i % TINTS.length].join(",")})`;

function loadImg(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image_load_failed"));
    img.src = src;
  });
}

function readPixels(img: HTMLImageElement, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

async function maskToPng(
  mask: Uint8ClampedArray,
  w: number,
  h: number,
): Promise<File> {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const img = new ImageData(w, h);
  for (let i = 0; i < mask.length; i++) {
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = mask[i];
  }
  c.getContext("2d")!.putImageData(img, 0, 0);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new Error("가림판을 만들지 못했습니다. 다시 시도해 주세요.");
  return new File([blob], "mask.png", { type: "image/png" });
}

export function ImageSceneEditor({
  initial,
  busy,
  onBusy,
  onError,
  ref,
}: {
  initial: ImageScene | null;
  busy: boolean;
  onBusy: (b: boolean) => void;
  onError: (text: string | null) => void;
  ref?: Ref<ImageSceneHandle>;
}) {
  const [imagePath, setImagePath] = useState<string | null>(
    initial?.image_path ?? null,
  );
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [regions, setRegions] = useState<Region[]>(
    () =>
      initial?.regions.map((r) => ({
        name: r.name,
        maskPath: r.mask_path,
        mask: null,
        dirty: false,
      })) ?? [],
  );
  const [selected, setSelected] = useState<number | null>(
    initial?.regions.length ? 0 : null,
  );
  const [tool, setTool] = useState<Tool>("ai");
  const [brush, setBrush] = useState(24);
  const [aiStatus, setAiStatus] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<ImageData | null>(null);
  const segRef = useRef<Segmenter | null>(null);
  const pointsRef = useRef<Map<number, Point[]>>(new Map());
  const drawing = useRef(false);
  const lastPoint = useRef<{ nx: number; ny: number } | null>(null);
  const frame = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const regionsRef = useRef(regions);
  useEffect(() => {
    regionsRef.current = regions;
  }, [regions]);

  // 이미지와 (있으면) 저장된 가림판 불러오기
  useEffect(() => {
    if (!imagePath) return;
    let alive = true;
    (async () => {
      try {
        const img = await loadImg(imagePathUrl(imagePath));
        if (!alive) return;
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        baseRef.current = readPixels(img, w, h);
        segRef.current = new Segmenter(imagePathUrl(imagePath));
        const loaded = await Promise.all(
          regionsRef.current.map(async (r) => {
            if (r.mask || !r.maskPath) return r;
            const d = readPixels(
              await loadImg(imagePathUrl(r.maskPath)),
              w,
              h,
            ).data;
            const mask = new Uint8ClampedArray(w * h);
            for (let i = 0; i < mask.length; i++)
              mask[i] = d[i * 4 + 3] > 127 ? 255 : 0;
            return { ...r, mask };
          }),
        );
        if (!alive) return;
        setRegions(loaded);
        setSize({ w, h });
      } catch {
        if (alive)
          onError("무대 이미지를 불러오지 못했습니다. 새로고침해 주세요.");
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 이미지가 바뀔 때만
  }, [imagePath]);

  // 그림 그리기: 원래 이미지 + 옷 영역 색칠(고른 옷은 진하게)
  useEffect(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const base = baseRef.current;
      if (!canvas || !base || !size) return;
      canvas.width = size.w;
      canvas.height = size.h;
      const out = new ImageData(
        new Uint8ClampedArray(base.data),
        size.w,
        size.h,
      );
      const d = out.data;
      regions.forEach((r, i) => {
        if (!r.mask) return;
        const [tr, tg, tb] = TINTS[i % TINTS.length];
        const k = i === selected ? 0.55 : 0.28;
        for (let p = 0; p < r.mask.length; p++) {
          if (!r.mask[p]) continue;
          const q = p * 4;
          d[q] = d[q] * (1 - k) + tr * k;
          d[q + 1] = d[q + 1] * (1 - k) + tg * k;
          d[q + 2] = d[q + 2] * (1 - k) + tb * k;
        }
      });
      canvas.getContext("2d")!.putImageData(out, 0, 0);
    });
  }, [regions, selected, size]);

  useImperativeHandle(ref, () => ({
    async commit() {
      if (!imagePath || !size) throw new Error("무대 이미지를 올려 주세요.");
      const list = regionsRef.current;
      if (list.length === 0)
        throw new Error("색을 바꿀 옷을 하나 이상 추가해 주세요.");
      list.forEach((r, i) => {
        if (!r.name.trim())
          throw new Error(`${i + 1}번째 옷의 이름을 써 주세요.`);
        if (!r.mask || !r.mask.some((v) => v > 0))
          throw new Error(
            `'${r.name}' 영역이 비어 있습니다. 그림에서 옷을 표시해 주세요.`,
          );
      });
      const saved: Region[] = [];
      for (const r of list) {
        if (!r.dirty && r.maskPath) {
          saved.push(r);
          continue;
        }
        const form = new FormData();
        form.append("file", await maskToPng(r.mask!, size.w, size.h));
        const up = await uploadImageAction(form);
        if (!up.ok) throw new Error(up.message);
        saved.push({ ...r, maskPath: up.path, dirty: false });
      }
      setRegions(saved);
      return {
        kind: "image",
        image_path: imagePath,
        regions: saved.map((r) => ({
          name: r.name.trim().slice(0, 30),
          mask_path: r.maskPath!,
        })),
      };
    },
  }));

  async function onImage(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
      return onError("JPG, PNG, WEBP 이미지를 골라 주세요.");
    const problem = checkFile(file, "photo");
    if (problem) return onError(problem);
    if (
      regions.some((r) => r.mask) &&
      !confirm("이미지를 바꾸면 지금 정한 옷 영역이 모두 지워집니다. 바꿀까요?")
    )
      return;
    onError(null);
    onBusy(true);
    try {
      const form = new FormData();
      form.append("file", await stillFromFile(file, "photo"));
      const r = await uploadImageAction(form);
      if (!r.ok) throw new Error(r.message);
      pointsRef.current.clear();
      setRegions((list) =>
        list.map((x) => ({ ...x, mask: null, maskPath: null, dirty: true })),
      );
      setSize(null);
      setImagePath(r.path);
      if (regions.length === 0) {
        setRegions([
          { name: "1번 인물 상의", maskPath: null, mask: null, dirty: true },
        ]);
        setSelected(0);
      }
    } catch (e) {
      onError(
        e instanceof Error && e.message.length > 12
          ? e.message
          : "이미지를 올리지 못했습니다. 다른 이미지를 골라 주세요.",
      );
    } finally {
      onBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function addRegion() {
    if (regions.length >= MAX_REGIONS) return;
    setRegions((list) => [
      ...list,
      {
        name: `${list.length + 1}번 옷`,
        maskPath: null,
        mask: null,
        dirty: true,
      },
    ]);
    setSelected(regions.length);
    setTool("ai");
  }

  function removeRegion(i: number) {
    if (regions[i].mask && !confirm(`'${regions[i].name}'을(를) 지울까요?`))
      return;
    const next = new Map<number, Point[]>();
    pointsRef.current.forEach((pts, k) => {
      if (k < i) next.set(k, pts);
      else if (k > i) next.set(k - 1, pts);
    });
    pointsRef.current = next;
    setRegions((list) => list.filter((_, j) => j !== i));
    setSelected((s) =>
      s === null ? null : s === i ? null : s > i ? s - 1 : s,
    );
  }

  const patchRegion = (i: number, patch: Partial<Region>) =>
    setRegions((list) =>
      list.map((r, j) => (j === i ? { ...r, ...patch } : r)),
    );

  function toImage(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      nx: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      ny: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
      scale: size ? size.w / r.width : 1,
    };
  }

  /** (fromX,fromY) 에서 (nx,ny) 까지 붓 자국을 잇는다 (빠르게 그어도 끊기지 않게) */
  function paintAt(
    nx: number,
    ny: number,
    scale: number,
    from: { nx: number; ny: number } | null = null,
  ) {
    if (selected === null || !size) return;
    const value = tool === "brush" ? 255 : 0;
    const rad = (brush / 2) * scale;
    const start = from ?? { nx, ny };
    const dist = Math.hypot((nx - start.nx) * size.w, (ny - start.ny) * size.h);
    const steps = Math.max(1, Math.ceil(dist / Math.max(1, rad / 2)));
    setRegions((list) =>
      list.map((r, j) => {
        if (j !== selected) return r;
        const mask = r.mask
          ? new Uint8ClampedArray(r.mask)
          : new Uint8ClampedArray(size.w * size.h);
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const cx = (start.nx + (nx - start.nx) * t) * size.w;
          const cy = (start.ny + (ny - start.ny) * t) * size.h;
          for (
            let y = Math.max(0, Math.floor(cy - rad));
            y <= Math.min(size.h - 1, Math.ceil(cy + rad));
            y++
          ) {
            for (
              let x = Math.max(0, Math.floor(cx - rad));
              x <= Math.min(size.w - 1, Math.ceil(cx + rad));
              x++
            ) {
              if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad)
                mask[y * size.w + x] = value;
            }
          }
        }
        return { ...r, mask, dirty: true };
      }),
    );
  }

  async function aiAt(nx: number, ny: number) {
    if (selected === null || !size || !segRef.current || aiBusy) return;
    const target = selected;
    const pts = [
      ...(pointsRef.current.get(target) ?? []),
      { x: nx, y: ny, positive: tool === "ai" },
    ];
    pointsRef.current.set(target, pts);
    setAiBusy(true);
    onError(null);
    try {
      const mask = await segRef.current.segment(
        pts,
        size.w,
        size.h,
        setAiStatus,
      );
      patchRegion(target, { mask, dirty: true });
    } catch {
      pointsRef.current.set(target, pts.slice(0, -1));
      onError(
        "AI로 찾지 못했습니다. 인터넷 연결을 확인하거나, 붓으로 직접 칠해 주세요.",
      );
    } finally {
      setAiBusy(false);
      setAiStatus("");
    }
  }

  function onDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (selected === null)
      return onError("먼저 아래에서 색을 바꿀 옷을 고르거나 추가해 주세요.");
    const { nx, ny, scale } = toImage(e);
    if (tool === "ai" || tool === "ai-out") return void aiAt(nx, ny);
    drawing.current = true;
    lastPoint.current = { nx, ny };
    e.currentTarget.setPointerCapture(e.pointerId);
    paintAt(nx, ny, scale);
  }

  function onMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const { nx, ny, scale } = toImage(e);
    paintAt(nx, ny, scale, lastPoint.current);
    lastPoint.current = { nx, ny };
  }

  function clearSelected() {
    if (selected === null) return;
    pointsRef.current.delete(selected);
    patchRegion(selected, { mask: null, dirty: true });
  }

  const TOOLS: Array<[Tool, string]> = [
    ["ai", "AI: 옷 누르기"],
    ["ai-out", "AI: 옷 아닌 곳 빼기"],
    ["brush", "붓"],
    ["erase", "지우개"],
  ];

  return (
    <div className="space-y-3">
      <label className={`${btn.secondary} cursor-pointer`}>
        {busy
          ? "올리는 중…"
          : imagePath
            ? "무대 이미지 바꾸기"
            : "무대 이미지 올리기"}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => onImage(e.target.files?.[0])}
        />
      </label>

      {imagePath && (
        <>
          <div
            className="flex flex-wrap items-center gap-2"
            role="radiogroup"
            aria-label="도구"
          >
            {TOOLS.map(([t, label]) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tool === t}
                onClick={() => setTool(t)}
                className={`rounded-lg border px-3 py-1.5 text-sm ${tool === t ? "border-amber-500 bg-amber-50 font-semibold" : "border-zinc-300"}`}
              >
                {label}
              </button>
            ))}
            {(tool === "brush" || tool === "erase") && (
              <label className="flex items-center gap-1 text-sm text-zinc-600">
                굵기
                <input
                  type="range"
                  min={6}
                  max={80}
                  value={brush}
                  onChange={(e) => setBrush(Number(e.target.value))}
                />
              </label>
            )}
          </div>
          <p className="text-xs text-zinc-500">
            {tool === "ai"
              ? "옷을 누르면 AI가 그 옷의 테두리를 찾습니다. 덜 잡힌 곳은 한 번 더 누르세요."
              : tool === "ai-out"
                ? "잘못 잡힌 곳(머리카락, 가방 등)을 누르면 AI가 그 부분을 뺍니다."
                : tool === "brush"
                  ? "문질러서 옷 영역을 더합니다."
                  : "문질러서 옷 영역을 지웁니다."}
            {aiStatus && (
              <span className="ml-1 font-medium text-amber-700">
                {aiStatus}
              </span>
            )}
            {aiBusy && !aiStatus && (
              <span className="ml-1 font-medium text-amber-700">
                AI가 찾는 중…
              </span>
            )}
          </p>

          <div className="overflow-hidden rounded-lg border border-zinc-200">
            {!size && (
              // eslint-disable-next-line @next/next/no-img-element -- 불러오는 동안 원래 이미지
              <img
                src={imagePathUrl(imagePath)}
                alt="무대 이미지"
                className="block h-auto w-full opacity-60"
              />
            )}
            <canvas
              ref={canvasRef}
              aria-label="옷 영역 정하기"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={() => (drawing.current = false)}
              onPointerCancel={() => (drawing.current = false)}
              className={`block h-auto w-full touch-none ${size ? "" : "hidden"} ${aiBusy ? "cursor-wait" : "cursor-crosshair"}`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-medium">
                색을 바꿀 옷 ({regions.length}/{MAX_REGIONS})
              </h3>
              <button
                type="button"
                className={btn.small}
                disabled={regions.length >= MAX_REGIONS}
                onClick={addRegion}
              >
                + 옷 추가
              </button>
            </div>
            {regions.length === 0 && (
              <p className="text-sm text-zinc-500">
                ‘+ 옷 추가’를 누른 뒤 그림에서 옷을 누르세요.
              </p>
            )}
            <ul className="space-y-1.5">
              {regions.map((r, i) => (
                <li
                  key={i}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${i === selected ? "border-amber-500 bg-amber-50" : "border-zinc-200"}`}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(i)}
                    className="flex shrink-0 items-center gap-1.5 text-sm"
                    aria-label={`${r.name} 고르기`}
                  >
                    <span
                      className="inline-block h-4 w-4 rounded"
                      style={{ backgroundColor: tintCss(i) }}
                    />
                    {i === selected ? "편집 중" : "고르기"}
                  </button>
                  <input
                    value={r.name}
                    maxLength={30}
                    onFocus={() => setSelected(i)}
                    onChange={(e) => patchRegion(i, { name: e.target.value })}
                    className={`${input} py-1 text-sm`}
                    aria-label={`${i + 1}번째 옷 이름`}
                  />
                  <span
                    className={`shrink-0 text-xs ${r.mask && r.mask.some((v) => v) ? "text-green-700" : "text-red-600"}`}
                  >
                    {r.mask && r.mask.some((v) => v) ? "표시됨" : "비어 있음"}
                  </span>
                  <button
                    type="button"
                    className="shrink-0 text-sm text-zinc-500 hover:text-red-600"
                    onClick={() => removeRegion(i)}
                    aria-label={`${r.name} 지우기`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            {selected !== null && regions[selected] && (
              <button
                type="button"
                className={btn.small}
                onClick={clearSelected}
              >
                ‘{regions[selected].name}’ 영역 비우기
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
