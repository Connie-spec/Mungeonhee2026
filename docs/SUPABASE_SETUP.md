# Supabase와 구글 로그인 연결 안내

연습 모드에서 실제 수업용으로 바꾸는 순서입니다. 계정 만들기와 비밀번호·키 입력은 선생님이 직접 하시고,
값은 채팅에 붙여넣지 말고 `.env.local` 파일에만 적어 주세요.

## 1. Supabase 프로젝트 만들기

1. https://supabase.com 에 가입합니다(무료 요금제).
2. **New project**를 누릅니다.
   - Name: 예) `mungeon-art`
   - Database Password: 새로 정하고 따로 안전하게 보관합니다. (5번에서 씁니다)
   - Region: **Northeast Asia (Seoul)**
3. 프로젝트가 준비될 때까지 1~2분 기다립니다.

## 2. 데이터베이스 구조 올리기

1. 왼쪽 메뉴 **SQL Editor**를 엽니다.
2. 이 폴더의 `supabase/migrations` 안 파일을 **이름 순서대로** 하나씩 열어 내용을 붙여넣고 **Run**을 누릅니다.
   1. `20261218000001_schema.sql`
   2. `20261218000002_concepts.sql`
   3. `20261218000003_storage.sql`
   4. `20261218000004_teacher.sql`
3. 각각 "Success"가 나오면 됩니다. 오류가 나면 그 화면을 Claude에게 보여 주세요(비밀번호·키는 가리고).

## 3. 구글 로그인 키 만들기 (Google Cloud)

1. https://console.cloud.google.com 에서 새 프로젝트를 만듭니다.
2. **API 및 서비스 > OAuth 동의 화면**: 앱 이름(예: 조형 요소와 원리), 지원 이메일을 적고 저장합니다.
3. **API 및 서비스 > 사용자 인증 정보 > 사용자 인증 정보 만들기 > OAuth 클라이언트 ID**
   - 애플리케이션 유형: **웹 애플리케이션**
   - 승인된 리디렉션 URI: `https://<프로젝트 주소>.supabase.co/auth/v1/callback`
     (Supabase > Authentication > Sign In / Providers > Google 화면에 정확한 주소가 나와 있습니다)
4. 만들어진 **클라이언트 ID**와 **클라이언트 보안 비밀번호**를 복사해 둡니다.

## 4. Supabase에 구글 로그인 켜기

1. Supabase > **Authentication > Sign In / Providers > Google**을 켜고,
   3번의 클라이언트 ID와 보안 비밀번호를 붙여넣고 저장합니다.
2. **Authentication > URL Configuration**
   - Site URL: `http://localhost:3000`
   - Redirect URLs에 추가: `http://localhost:3000/auth/callback`
   - (나중에 인터넷에 배포하면 그 주소의 `/auth/callback`도 추가합니다)

## 5. 이 PC에 연결 값 적기

1. 프로젝트 폴더의 `.env.example`을 복사해 `.env.local`로 이름을 바꿉니다.
2. 파일 안 설명대로 세 값을 채웁니다.
3. 개발 서버를 다시 켜면 로그인 화면이 "구글 계정으로 로그인"으로 바뀝니다.

## 연결 뒤 확인할 것

- 구글 로그인 → 새 수업 만들기 → 사진 올리기 → 저장 → 학생 등록 → 공개
- 다른 구글 계정으로 로그인하면 첫 계정의 수업이 보이지 않아야 합니다.
