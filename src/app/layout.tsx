import type { Metadata } from "next";
import "./globals.css";

const TITLE = "일상과 예술에서 만나는 조형 요소와 원리";
const DESCRIPTION = "고등학교 미술 2차시 개인 학습 웹앱";

// 링크 미리보기 그림(src/app/opengraph-image.png)은 절대 주소가 필요하다
function siteUrl() {
  const url =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
    "http://localhost:3000";
  return new URL(url);
}

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { type: "website", locale: "ko_KR", title: TITLE, description: DESCRIPTION, siteName: TITLE },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
