// 문항 사진·GIF·MP4를 보여 준다. 경로에 무작위 id가 들어 있어 같은 주소의 파일은 바뀌지 않으므로 오래 저장해 둔다.
// 영상은 브라우저(특히 아이폰 사파리)가 앞뒤로 옮겨 보며 일부분(Range)만 달라고 하므로 그것도 받아 준다.
import { readImage } from "@/lib/storage";

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const img = await readImage(path.join("/"));
  if (!img) return new Response("Not found", { status: 404 });
  const headers: Record<string, string> = {
    "Content-Type": img.type,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  };
  const size = img.bytes.byteLength;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start: number;
    let end: number;
    if (range[1]) {
      start = Number(range[1]);
      end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    } else {
      // 'bytes=-500' 은 끝에서 500바이트
      start = Math.max(0, size - Number(range[2]));
      end = size - 1;
    }
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    }
    return new Response(img.bytes.slice(start, end + 1) as BodyInit, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(img.bytes as BodyInit, { headers: { ...headers, "Content-Length": String(size) } });
}
