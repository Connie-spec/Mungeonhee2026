import { Suspense } from "react";
import { BgmRoute } from "@/components/race/BgmControl";

// 학습 화면들(처음 화면, 문항 화면)을 오가도 배경음악이 끊기지 않게 레이아웃에 하나만 둔다
export default function LearnLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <BgmRoute />
      </Suspense>
      {children}
    </>
  );
}
