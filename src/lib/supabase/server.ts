import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseAnonKey, supabaseUrl } from "../config";

/** 서버에서 쓰는 Supabase 클라이언트. 교사의 로그인 쿠키를 읽고 갱신한다. */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) cookieStore.set(name, value, options);
        } catch {
          // 화면을 그리는 중에는 쿠키를 쓸 수 없다. proxy.ts가 갱신을 맡는다.
        }
      },
    },
  });
}
