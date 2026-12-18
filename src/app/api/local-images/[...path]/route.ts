// 연습 모드에서 이 PC에 저장한 사진을 보여 준다. 실제 모드에서는 404.
import { readLocalImage } from "@/lib/storage";

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const img = await readLocalImage(path.join("/"));
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.bytes), {
    headers: { "Content-Type": img.type, "Cache-Control": "private, max-age=3600" },
  });
}
