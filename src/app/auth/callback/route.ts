// 구글 로그인 후 돌아오는 주소. 받은 코드를 로그인 세션으로 바꾼다.
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "/teacher";
  // 우리 사이트 안의 경로로만 보낸다
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/teacher";

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL("/teacher/login?error=1", url.origin));
}
