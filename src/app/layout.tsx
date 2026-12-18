import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "일상과 예술에서 만나는 조형 요소와 원리",
  description: "고등학교 미술 2차시 개인 학습 웹앱",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
