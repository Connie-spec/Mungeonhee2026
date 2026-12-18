// 문항 사진을 보여 준다. 경로에 무작위 id가 들어 있어 같은 주소의 사진은 바뀌지 않으므로 오래 저장해 둔다.
import { readImage } from "@/lib/storage";

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const img = await readImage(path.join("/"));
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(img.bytes as BodyInit, {
    headers: {
      "Content-Type": img.type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
