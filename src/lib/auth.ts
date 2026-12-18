import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { appMode } from "./config";
import { PRACTICE_TEACHER_ID } from "./db/local";
import { createSupabaseServerClient } from "./supabase/server";

export const PRACTICE_COOKIE = "practice_teacher";

/** 로그인한 교사의 id. 로그인하지 않았으면 null */
export async function currentTeacherId(): Promise<string | null> {
  // 쿠키를 먼저 읽어야 이 화면이 요청마다 새로 그려진다(빌드할 때 미리 그리지 않음).
  const store = await cookies();
  if (appMode() === "practice") {
    return store.get(PRACTICE_COOKIE)?.value === "1" ? PRACTICE_TEACHER_ID : null;
  }
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** 교사 화면과 교사 동작에서 반드시 먼저 부른다. 로그인하지 않았으면 로그인 화면으로 보낸다. */
export async function requireTeacher(): Promise<string> {
  const id = await currentTeacherId();
  if (!id) redirect("/teacher/login");
  return id;
}
