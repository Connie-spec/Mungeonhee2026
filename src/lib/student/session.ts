// 학생 입장 정보(수업 코드 + 식별값)를 이 기기의 브라우저 쿠키에 기억한다.
import { cookies } from "next/headers";
import { getDatabase } from "../db";
import { enter, type StudentState } from "./data";

export const STUDENT_COOKIE = "student_session";
export type StudentSession = { code: string; key: string };

export async function readSession(): Promise<StudentSession | null> {
  const raw = (await cookies()).get(STUDENT_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    return typeof v.code === "string" && typeof v.key === "string" ? { code: v.code, key: v.key } : null;
  } catch {
    return null;
  }
}

/** 기억한 입장 정보로 학생 상태를 불러온다. 정보가 없거나 맞지 않으면 null */
export async function loadStudent(): Promise<{ session: StudentSession; state: StudentState } | null> {
  const session = await readSession();
  if (!session) return null;
  const db = await getDatabase();
  try {
    const state = await db.run({ role: "anon" }, (tx) => enter(tx, session.code, session.key));
    return { session, state };
  } catch (e) {
    // 코드·식별값이 맞지 않거나 공개가 멈춘 경우만 "입장 전"으로 본다. 다른 오류는 그대로 알린다.
    if (e instanceof Error && e.message.includes("invalid_login")) return null;
    throw e;
  }
}
