-- 배포 서버(postgres.js)에서 JSON 값이 한 번 더 문자열로 감싸져 저장된 경우를 되돌린다.
-- 예: scene 이 {"colors": [...]} 가 아니라 "{\"colors\": [...]}" 문자열로 들어간 문항.
update public.bank_questions
   set scene = (scene #>> '{}')::jsonb
 where scene is not null and jsonb_typeof(scene) = 'string';

update public.bank_questions
   set examples = (examples #>> '{}')::jsonb
 where examples is not null and jsonb_typeof(examples) = 'string';
