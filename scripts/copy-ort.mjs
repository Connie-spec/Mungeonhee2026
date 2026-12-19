// 교사 화면의 옷 찾기 AI가 쓰는 파일(transformers.js 브라우저용, onnxruntime)을 public/ort 로 복사한다.
// 다른 사이트(CDN)에서 실행 코드를 받지 않고 이 앱이 직접 내주기 위해서다. (git 에는 넣지 않는다)
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const nm = join(process.cwd(), "node_modules");
const files = [
  [join(nm, "@huggingface", "transformers", "dist", "transformers.min.js"), "transformers.min.js"],
  [join(nm, "onnxruntime-web", "dist", "ort-wasm-simd-threaded.asyncify.mjs"), "ort-wasm-simd-threaded.asyncify.mjs"],
  [join(nm, "onnxruntime-web", "dist", "ort-wasm-simd-threaded.asyncify.wasm"), "ort-wasm-simd-threaded.asyncify.wasm"],
];
const out = join(process.cwd(), "public", "ort");
mkdirSync(out, { recursive: true });
for (const [from, name] of files) copyFileSync(from, join(out, name));
console.log("옷 찾기 AI 파일을 public/ort 에 복사했습니다.");
