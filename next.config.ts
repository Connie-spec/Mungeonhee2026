import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 연습 모드 데이터베이스(PGlite)는 번들에 넣지 않고 그대로 불러온다
  serverExternalPackages: ["@electric-sql/pglite"],
  // 배포한 서버가 처음 켜질 때 데이터베이스 설정 파일을 읽어 적용한다
  outputFileTracingIncludes: {
    "/**": ["./supabase/migrations/*.sql"],
  },
  experimental: {
    serverActions: {
      // 사진은 브라우저에서 줄인 뒤 올리지만, 여유를 둔다
      bodySizeLimit: "5mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
