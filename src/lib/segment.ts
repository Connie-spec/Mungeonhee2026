// 교사 화면 전용: 브라우저 안의 AI(SlimSAM, '사물 오려내기' 모델)로 누른 곳의 옷 영역을 찾는다.
// AI 프로그램(transformers.js, onnxruntime)은 이 앱이 /ort/ 에서 직접 내주고 (서버에는 넣지 않는다), 모델 파일(약 30MB)은 처음 한 번 내려받아 브라우저에 보관된다.

const MODEL_ID = "Xenova/slimsam-77-uniform";

/* eslint-disable @typescript-eslint/no-explicit-any -- transformers.js 의 형식은 느슨하게 다룬다 */
type Lib = any;

let libPromise: Promise<{ T: Lib; model: any; processor: any }> | null = null;

function loadModel(onStatus?: (text: string) => void) {
  if (!libPromise) {
    libPromise = (async () => {
      onStatus?.("AI 준비 중… (처음 한 번은 약 30MB를 내려받아 1~2분 걸릴 수 있어요)");
      // 번들러가 서버 쪽에 넣지 않도록, 브라우저에서 주소로 직접 불러온다
      const load = new Function("u", "return import(u)") as (u: string) => Promise<Lib>;
      const T: Lib = await load("/ort/transformers.min.js");
      T.env.allowLocalModels = false;
      T.env.backends.onnx.wasm.wasmPaths = {
        mjs: "/ort/ort-wasm-simd-threaded.asyncify.mjs",
        wasm: "/ort/ort-wasm-simd-threaded.asyncify.wasm",
      };
      const [model, processor] = await Promise.all([
        T.SamModel.from_pretrained(MODEL_ID, { dtype: "fp32", device: "wasm" }),
        T.AutoProcessor.from_pretrained(MODEL_ID),
      ]);
      return { T, model, processor };
    })();
    libPromise.catch(() => {
      libPromise = null;
    });
  }
  return libPromise;
}

export type Point = { x: number; y: number; positive: boolean };

/** 한 이미지에 대한 AI 준비물(이미지 분석 결과). 이미지가 바뀌면 새로 만든다 */
export class Segmenter {
  private ready: Promise<{ T: Lib; model: any; processor: any; inputs: any; embeddings: any }> | null = null;

  constructor(private imageUrl: string) {}

  prepare(onStatus?: (text: string) => void) {
    if (!this.ready) {
      this.ready = (async () => {
        const { T, model, processor } = await loadModel(onStatus);
        onStatus?.("AI가 그림을 살펴보는 중…");
        const image = await T.RawImage.read(new URL(this.imageUrl, location.href).href);
        const inputs = await processor(image);
        const embeddings = await model.get_image_embeddings(inputs);
        onStatus?.("");
        return { T, model, processor, inputs, embeddings };
      })();
      this.ready.catch(() => {
        this.ready = null;
      });
    }
    return this.ready;
  }

  /** 누른 점들(옷 안 = positive, 옷 밖 = negative)로 영역을 찾아 0/255 가림판으로 돌려준다 */
  async segment(points: Point[], width: number, height: number, onStatus?: (text: string) => void): Promise<Uint8ClampedArray> {
    const { T, model, processor, inputs, embeddings } = await this.prepare(onStatus);
    const [rh, rw] = inputs.reshaped_input_sizes[0];
    const coords = points.flatMap((p) => [p.x * rw, p.y * rh]);
    const input_points = new T.Tensor("float32", coords, [1, 1, points.length, 2]);
    const input_labels = new T.Tensor(
      "int64",
      points.map((p) => (p.positive ? BigInt(1) : BigInt(0))),
      [1, 1, points.length],
    );
    const out = await model({ ...embeddings, input_points, input_labels });
    const masks = await processor.post_process_masks(out.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes);
    const scores: number[] = Array.from(out.iou_scores.data as Float32Array);
    const best = scores.indexOf(Math.max(...scores));
    const m = masks[0]; // [1, 3, H, W]
    const [, , mh, mw] = m.dims as number[];
    const data = m.data as Uint8Array | boolean[];
    const plane = mh * mw;
    const result = new Uint8ClampedArray(width * height);
    // 가림판 크기가 이미지와 다르면 가까운 점으로 맞춘다
    for (let y = 0; y < height; y++) {
      const sy = Math.min(mh - 1, Math.floor((y * mh) / height));
      for (let x = 0; x < width; x++) {
        const sx = Math.min(mw - 1, Math.floor((x * mw) / width));
        if (data[best * plane + sy * mw + sx]) result[y * width + x] = 255;
      }
    }
    return result;
  }
}
