// 교사 로그인
//  - 연습 모드: "연습용 교사로 들어가기" 버튼 (이 PC 전용)
//  - 배포 모드: Vercel에 넣어 둔 교사 비밀번호(TEACHER_PASSWORD)
// 로그인하면 비밀번호에서 만든 서명을 쿠키에 담는다. 비밀번호를 바꾸면 기존 로그인은 모두 풀린다.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { appMode, teacherPassword } from "./config";
import { TEACHER_ID } from "./db/migrate";

export const PRACTICE_COOKIE = "practice_teacher";
export const TEACHER_COOKIE = "teacher_session";
export const TEACHER_SESSION_DAYS = 30;

/** 비밀번호로 만든 로그인 표시. 비밀번호 자체는 쿠키에 넣지 않는다. */
export function teacherSessionToken(password: string) {
  return createHmac("sha256", password).update("mungeon-teacher-session-v1").digest("hex");
}

const sameText = (a: string, b: string) => {
  // 길이와 상관없이 같은 시간에 비교한다
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
};

/** 입력한 비밀번호가 맞는지 */
export function checkTeacherPassword(input: string) {
  const password = teacherPassword();
  return !!password && sameText(input, password);
}

/** 로그인한 교사의 id. 로그인하지 않았으면 null */
export async function currentTeacherId(): Promise<string | null> {
  // 쿠키를 먼저 읽어야 이 화면이 요청마다 새로 그려진다(빌드할 때 미리 그리지 않음).
  const store = await cookies();
  if (appMode() === "practice") {
    return store.get(PRACTICE_COOKIE)?.value === "1" ? TEACHER_ID : null;
  }
  const password = teacherPassword();
  const token = store.get(TEACHER_COOKIE)?.value;
  if (!password || !token) return null;
  return sameText(token, teacherSessionToken(password)) ? TEACHER_ID : null;
}

/** 교사 화면과 교사 동작에서 반드시 먼저 부른다. 로그인하지 않았으면 로그인 화면으로 보낸다. */
export async function requireTeacher(): Promise<string> {
  const id = await currentTeacherId();
  if (!id) redirect("/teacher/login");
  return id;
}
