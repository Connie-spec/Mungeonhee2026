// 실행 모드
//  - server: 데이터베이스 주소가 있을 때 (Vercel 배포, 실제 수업)
//  - practice: 없을 때. 이 PC 안의 연습용 데이터베이스와 연습용 교사 계정을 쓴다.
export type AppMode = "server" | "practice";

/**
 * 데이터베이스 주소. Vercel에서 Neon을 연결하면 DATABASE_URL이 자동으로 들어온다.
 * (연결 방식에 따라 POSTGRES_URL로 들어오는 경우도 받아 준다)
 */
export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

export function appMode(): AppMode {
  if (databaseUrl()) return "server";
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PRACTICE_MODE !== "1") {
    throw new Error("데이터베이스가 연결되지 않았습니다. Vercel의 Storage에서 데이터베이스를 연결해 주세요.");
  }
  return "practice";
}

/** 교사 비밀번호 (Vercel 환경 변수 TEACHER_PASSWORD). 배포 모드에서만 쓴다. */
export function teacherPassword(): string | undefined {
  const p = process.env.TEACHER_PASSWORD?.trim();
  return p ? p : undefined;
}
