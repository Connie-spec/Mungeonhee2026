# 일상과 예술에서 만나는 조형 요소와 원리

고등학교 미술 2차시 개인 학습 웹앱입니다. 요구사항은 [PRD.md](PRD.md)에 있습니다.

## 구성

- 웹앱: Next.js (`src/`)
- 데이터베이스: Supabase (`supabase/migrations/`)
  - `..._schema.sql`: 표 7개, 접근 규칙, 학생용 함수(입장·캐릭터·제출), 수업 복제
  - `..._concepts.sql`: 조형 요소 9개, 조형 원리 13개 풀이
  - `..._storage.sql`: 1차시 사진 저장소 (Supabase에서만 실행)
- 로고: `assets/logo-source.webp`(원본) → `src/app/favicon.ico`, `icon.png`, `apple-icon.png`
- 링크 미리보기(오픈그래프): `assets/og-source.webp`(원본) → `src/app/opengraph-image.jpg` (1200×630). 배포 후 `.env.local`의 `NEXT_PUBLIC_SITE_URL`에 사이트 주소를 넣습니다.
- 시작 음성: `public/sounds/start.wav` (학생이 '들어가기'로 입장에 성공하면 재생)
- 캐릭터 그림: `public/characters/boy.png`(팝 POP, 원래 2.png, 왼쪽), `public/characters/girl.png`(콘 CON, 원래 1.png, 오른쪽)

## 명령

```
npm run dev     # 개발 서버
npm test        # 데이터베이스 규칙 자동 점검 (Supabase 계정 없이 이 PC에서 실행)
npm run build   # 배포용 빌드
```

## 실행 모드

- **연습 모드** (기본): Supabase 연결 값이 없으면 이 PC 안의 연습용 데이터베이스(`.local-data/`)와 연습용 교사 계정으로 돌아갑니다.
- **실제 모드**: `.env.local`에 Supabase 연결 값을 넣으면 구글 로그인과 Supabase를 씁니다. 설정 순서는 [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)에 있습니다.
