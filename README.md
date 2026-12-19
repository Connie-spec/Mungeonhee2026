# 일상과 예술에서 만나는 조형 요소와 원리

고등학교 미술 2차시 개인 학습 웹앱입니다. 요구사항은 [PRD.md](PRD.md)에 있습니다.

## 구성

- 웹앱: Next.js (`src/`)
- 데이터베이스: Postgres (배포: Vercel에서 연결한 Neon, 이 PC: PGlite). 설정 파일은 `supabase/migrations/`에 있고 앱이 켜질 때 스스로 적용합니다.
  - `..._schema.sql` ~ `..._student.sql`: 첫 버전(수업·수업 코드 방식). `..._question_bank.sql`에서 지우고 바꿨습니다.
  - `..._concepts.sql`: 조형 요소 9개, 조형 원리 13개 풀이
  - `..._storage.sql`: 예전 Supabase 사진 저장소용 (지금은 적용하지 않음)
  - `..._open_entry.sql`: 문항 사진 저장 표
  - `..._question_bank.sql`: 지금 구조 — 문항 은행, 학생(학번+이름), 연습 판(무작위 10문항), 답
- 로고: `assets/logo-source.webp`(원본) → `src/app/favicon.ico`, `icon.png`, `apple-icon.png`
- 링크 미리보기(오픈그래프): `assets/og-source.webp`(원본) → `src/app/opengraph-image.jpg` (1200×630).
- 시작 음성: `public/sounds/start.wav` (학생이 '들어가기'로 입장에 성공하면 재생)
- 캐릭터 그림: `public/characters/boy.png`(팝 POP, 원래 2.png, 왼쪽), `public/characters/girl.png`(콘 CON, 원래 1.png, 오른쪽)

## 명령

```
npm run dev     # 개발 서버
npm test        # 데이터베이스 규칙 자동 점검 (이 PC에서 실행)
npm run build   # 배포용 빌드
```

## 실행 모드

- **연습 모드** (기본): 데이터베이스 주소가 없으면 이 PC 안의 연습용 데이터베이스(`.local-data/`)와 연습용 교사 계정으로 돌아갑니다.
- **배포 모드**: Vercel에 데이터베이스(`DATABASE_URL`)와 교사 비밀번호(`TEACHER_PASSWORD`)를 넣으면 실제 수업용으로 돌아갑니다. 순서는 [docs/DEPLOY.md](docs/DEPLOY.md)에 있습니다.
- 학생은 학번과 이름으로 들어오며, 처음 쓰는 학번·이름은 자동으로 등록됩니다. 교사는 시작 화면 오른쪽 위 **교사** 버튼으로 들어갑니다.
