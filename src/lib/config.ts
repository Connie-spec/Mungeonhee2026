// 실행 모드
//  - supabase: DATABASE_URL과 Supabase 주소·키가 있을 때 (실제 수업)
//  - practice: 없을 때. 이 PC 안의 연습용 데이터베이스와 연습용 교사 계정을 쓴다.
export type AppMode = "supabase" | "practice";

export function appMode(): AppMode {
  if (process.env.DATABASE_URL) return "supabase";
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PRACTICE_MODE !== "1") {
    throw new Error("DATABASE_URL이 설정되지 않았습니다. 배포 환경에서는 Supabase 연결이 필요합니다.");
  }
  return "practice";
}

export const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
