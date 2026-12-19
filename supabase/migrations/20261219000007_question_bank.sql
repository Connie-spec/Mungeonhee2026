-- =============================================================
-- 문항 은행 방식으로 바꾸기 (2026-12-19 선생님 승인)
--  * 수업·수업 코드·공개를 없앤다. 교사는 문항 은행 하나에 문항을 모은다.
--  * 문항 종류: 사진 문항(photo: 예술 작품편 art / 일상생활편 daily),
--               의상 색 문항(color: 앱이 그린 무대의 인물 5명 의상 색)
--  * 학생은 학번 + 이름으로 들어온다(같은 학번·이름이면 같은 학생).
--  * 한 판 = 무작위 10문항. 덜 푼 문항부터 고른다(80개를 다 풀면 다시 처음부터 섞이는 효과).
--  * 답에는 그때 본 문항 내용을 함께 저장해, 교사가 문항을 고쳐도 학생 기록은 그대로다.
-- 예전 수업·학생·제출 자료(시험용)는 지운다. 개념(concepts)과 문항 사진(question_images)은 그대로 쓴다.
-- =============================================================

drop table if exists public.submissions, public.students, public.example_answers,
  public.question_versions, public.questions, public.classes cascade;

drop function if exists public.generate_class_code();
drop function if exists public.check_question_version();
drop function if exists public.check_current_version();
drop function if exists public.protect_submitted_questions();
drop function if exists public.is_class_owner(uuid);
drop function if exists public.is_question_owner(uuid);
drop function if exists public.is_version_owner(uuid);
drop function if exists public.is_student_owner(uuid);
drop function if exists public._find_student(text, text);
drop function if exists public._student_progress(uuid, uuid);
drop function if exists public.student_enter(text, text);
drop function if exists public.student_join(text, text);
drop function if exists public.student_set_character(text, text, text);
drop function if exists public.student_submit(text, text, uuid, uuid, text[], jsonb, jsonb, text);
drop function if exists public.student_self_check(text, text, uuid, text, text, text);
drop function if exists public.clone_class(uuid, text);
drop function if exists public.create_class(text);
drop function if exists public.save_question(uuid, text, text, text, jsonb);
drop function if exists public.move_question(uuid, int);
drop function if exists public.add_students(uuid, text[]);
drop function if exists public.class_publish_issues(uuid);
drop function if exists public.publish_class(uuid);
drop function if exists public.unpublish_class(uuid);
drop function if exists public.keep_class_code();

-- -------------------------------------------------------------
-- 1. 문항 은행
--    scene(의상 색 문항): {"colors": ["#rrggbb" × 5]}  왼쪽부터 인물 1~5의 처음 의상 색
--    examples: [{concept_ids: [...], marks: [{x,y}], explanation: "..."}]
--    ready: 모든 칸을 채워 저장했으면 true. 학생에게는 ready이고 숨기지 않은 문항만 나간다.
-- -------------------------------------------------------------
create table public.bank_questions (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  no          int  generated always as identity,
  type        text not null check (type in ('photo', 'color')),
  category    text check (category in ('art', 'daily')),
  prompt      text not null default '' check (length(prompt) <= 500),
  image_path  text,
  scene       jsonb,
  examples    jsonb not null default '[]'::jsonb check (jsonb_typeof(examples) = 'array'),
  ready       boolean not null default false,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((type = 'photo' and scene is null) or (type = 'color' and image_path is null and category is null))
);
create index bank_questions_owner_idx on public.bank_questions (owner_id);

-- -------------------------------------------------------------
-- 2. 학생 (학번 + 이름)
-- -------------------------------------------------------------
create table public.students (
  id          uuid primary key default gen_random_uuid(),
  student_no  text not null check (length(student_no) between 1 and 20 and student_no = btrim(student_no)),
  name        text not null check (length(name) between 1 and 20 and name = btrim(name)),
  character   text check (character in ('girl', 'boy')),
  created_at  timestamptz not null default now(),
  unique (student_no, name)
);

-- -------------------------------------------------------------
-- 3. 연습 판 (무작위 10문항)
-- -------------------------------------------------------------
create table public.rounds (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.students (id) on delete cascade,
  question_ids uuid[] not null check (cardinality(question_ids) between 1 and 10),
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index rounds_student_idx on public.rounds (student_id, created_at desc);

-- -------------------------------------------------------------
-- 4. 답 (판 하나 × 문항 하나 = 1행)
--    snapshot: 학생이 답할 때의 문항 내용(type, category, prompt, image_path, scene, examples)
--    stage_state(의상 색): {"final": [색 5개], "candidates": [[색 5개], ...]}
-- -------------------------------------------------------------
create table public.answers (
  id           uuid primary key default gen_random_uuid(),
  round_id     uuid not null references public.rounds (id) on delete cascade,
  student_id   uuid not null references public.students (id) on delete cascade,
  question_id  uuid not null references public.bank_questions (id) on delete restrict,
  snapshot     jsonb not null,
  concept_ids  text[] not null,
  marks        jsonb not null,
  stage_state  jsonb,
  effect_text  text not null,
  self_check   jsonb check (self_check is null or (
                 jsonb_typeof(self_check) = 'object'
                 and self_check ->> 'concept' in ('yes', 'some', 'no')
                 and self_check ->> 'marks'   in ('yes', 'some', 'no')
                 and self_check ->> 'effect'  in ('yes', 'some', 'no'))),
  created_at   timestamptz not null default now(),
  unique (round_id, question_id)
);
create index answers_student_idx on public.answers (student_id, created_at desc);
create index answers_question_idx on public.answers (question_id);

-- =============================================================
-- 접근 규칙
-- 교사(authenticated)는 자기 문항을 고치고, 학생·판·답은 읽기만 한다.
-- 학생(anon)은 표를 직접 건드리지 못하고 student_* 함수만 부른다.
-- =============================================================
alter table public.bank_questions enable row level security;
alter table public.students       enable row level security;
alter table public.rounds         enable row level security;
alter table public.answers        enable row level security;

create policy bank_owner on public.bank_questions
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy students_teacher_read on public.students for select to authenticated using (true);
create policy rounds_teacher_read   on public.rounds   for select to authenticated using (true);
create policy answers_teacher_read  on public.answers  for select to authenticated using (true);

revoke all on public.bank_questions, public.students, public.rounds, public.answers from anon, authenticated;
grant select, insert, update, delete on public.bank_questions to authenticated;
grant select on public.students, public.rounds, public.answers to authenticated;

-- =============================================================
-- 도우미
-- =============================================================

-- 색 5개 목록인지 (#rrggbb)
create function public._valid_colors(p jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) = 5
     and not exists (
       select 1 from jsonb_array_elements(p) c
       where jsonb_typeof(c) <> 'string' or (c #>> '{}') !~ '^#[0-9a-f]{6}$');
$$;

-- 학생이 보는 문항 내용 (예시는 답한 뒤에만 따로 붙인다)
create function public._question_view(q public.bank_questions)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'type', q.type, 'category', q.category, 'prompt', q.prompt,
    'image_path', q.image_path, 'scene', q.scene);
$$;

-- 학번 + 이름으로 학생 찾기
create function public._find_student(p_no text, p_name text)
returns public.students
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s public.students;
begin
  select * into s from public.students
  where student_no = btrim(coalesce(p_no, '')) and name = btrim(coalesce(p_name, ''));
  if not found then
    raise exception 'invalid_login';
  end if;
  return s;
end;
$$;

-- 학생 화면 상태: 학생, 지금(또는 마지막) 판의 문항과 답, 쌓인 기록
create function public._student_state(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s public.students;
  r public.rounds;
begin
  select * into s from public.students where id = p_student_id;
  select * into r from public.rounds where student_id = s.id order by created_at desc limit 1;

  return jsonb_build_object(
    'student', jsonb_build_object('id', s.id, 'no', s.student_no, 'name', s.name, 'character', s.character),
    'bank_size', (select count(*)::int from public.bank_questions where ready and not hidden),
    'answered_total', (select count(*)::int from public.answers where student_id = s.id),
    'rounds_finished', (select count(*)::int from public.rounds where student_id = s.id and finished_at is not null),
    'round', case when r.id is null then null else jsonb_build_object(
      'id', r.id,
      'finished', r.finished_at is not null,
      'items', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'question_id', qid,
            'position', pos,
            'question', case when a.id is not null then a.snapshot - 'examples'
                             when q.id is not null then public._question_view(q) end,
            'answer', case when a.id is null then null else jsonb_build_object(
              'concept_ids', to_jsonb(a.concept_ids), 'marks', a.marks, 'stage_state', a.stage_state,
              'effect_text', a.effect_text, 'self_check', a.self_check) end,
            'examples', case when a.id is null then '[]'::jsonb else coalesce(a.snapshot -> 'examples', '[]'::jsonb) end)
          order by pos)
        from unnest(r.question_ids) with ordinality as t(qid, pos)
        left join public.bank_questions q on q.id = qid
        left join public.answers a on a.round_id = r.id and a.question_id = qid
      ), '[]'::jsonb)) end);
end;
$$;

-- =============================================================
-- 학생용 함수
-- =============================================================

-- 입장: 처음 쓰는 학번 + 이름이면 새로 등록한다
create function public.student_enter(p_no text, p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  n text := btrim(coalesce(p_no, ''));
  nm text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  sid uuid;
begin
  if n = '' then raise exception 'missing_no'; end if;
  if nm = '' then raise exception 'missing_name'; end if;
  if length(n) > 20 then raise exception 'no_too_long'; end if;
  if length(nm) > 20 then raise exception 'name_too_long'; end if;

  insert into public.students (student_no, name) values (n, nm)
  on conflict (student_no, name) do nothing;
  select id into sid from public.students where student_no = n and name = nm;
  return public._student_state(sid);
end;
$$;

-- 다시 불러오기(등록하지 않음)
create function public.student_state(p_no text, p_name text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return public._student_state((public._find_student(p_no, p_name)).id);
end;
$$;

create function public.student_set_character(p_no text, p_name text, p_character text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if p_character not in ('girl', 'boy') then
    raise exception 'invalid_character';
  end if;
  update public.students set character = p_character
  where id = (public._find_student(p_no, p_name)).id;
end;
$$;

-- 새 판 시작: 아직 끝나지 않은 판이 있으면 그 판을 그대로 쓴다.
-- 덜 푼 문항부터(같으면 무작위) 10개를 고른다.
create function public.student_start_round(p_no text, p_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s public.students;
  picked uuid[];
begin
  s := public._find_student(p_no, p_name);
  -- 남은 문항이 모두 지워진 판은 끝난 것으로 본다
  update public.rounds r set finished_at = now()
  where r.student_id = s.id and r.finished_at is null
    and not exists (
      select 1 from unnest(r.question_ids) qid
      join public.bank_questions q on q.id = qid
      where not exists (select 1 from public.answers a where a.round_id = r.id and a.question_id = qid));

  if exists (select 1 from public.rounds where student_id = s.id and finished_at is null) then
    return public._student_state(s.id);
  end if;

  select array_agg(id) into picked from (
    select q.id
    from public.bank_questions q
    where q.ready and not q.hidden
    order by (select count(*) from public.answers a where a.student_id = s.id and a.question_id = q.id), random()
    limit 10
  ) x;
  if picked is null then
    raise exception 'bank_empty';
  end if;

  insert into public.rounds (student_id, question_ids) values (s.id, picked);
  return public._student_state(s.id);
end;
$$;

-- 근거 표시 확인: 1~30개, x·y는 0~1
create or replace function public._valid_marks(p_marks jsonb, p_need_panel boolean)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(p_marks) = 'array'
     and jsonb_array_length(p_marks) between 1 and 30
     and not exists (
       select 1 from jsonb_array_elements(p_marks) m
       where jsonb_typeof(m) <> 'object'
          or jsonb_typeof(m -> 'x') <> 'number'
          or jsonb_typeof(m -> 'y') <> 'number'
          or (m ->> 'x')::numeric not between 0 and 1
          or (m ->> 'y')::numeric not between 0 and 1
          or (p_need_panel and coalesce(m ->> 'panel', '') not in ('before', 'after'))
     );
$$;

-- 답 제출: 지금 판의 문항에 한 번만. 다시 전송되면 처음 답을 그대로 둔다.
create function public.student_submit(
  p_no          text,
  p_name        text,
  p_round_id    uuid,
  p_question_id uuid,
  p_concept_ids text[],
  p_marks       jsonb,
  p_stage_state jsonb,
  p_effect_text text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s public.students;
  r public.rounds;
  q public.bank_questions;
  effect text := btrim(coalesce(p_effect_text, ''));
  inserted int;
begin
  s := public._find_student(p_no, p_name);
  select * into r from public.rounds where id = p_round_id and student_id = s.id;
  if not found or not (p_question_id = any (r.question_ids)) then
    raise exception 'question_not_found';
  end if;

  if exists (select 1 from public.answers where round_id = r.id and question_id = p_question_id) then
    return jsonb_build_object('already_submitted', true, 'finished', r.finished_at is not null);
  end if;

  select * into q from public.bank_questions where id = p_question_id;
  if not found then
    raise exception 'question_not_found';
  end if;

  if p_concept_ids is null or cardinality(p_concept_ids) = 0 then
    raise exception 'missing_concepts';
  end if;
  if q.type = 'color' and (p_stage_state is null or not public._valid_colors(p_stage_state -> 'final')) then
    raise exception 'missing_final';
  end if;
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) = 0 then
    raise exception 'missing_marks';
  end if;
  if effect = '' then
    raise exception 'missing_effect';
  end if;

  -- 개념 1~3개, 중복 없음, 의상 색 문항은 조형 원리만
  if cardinality(p_concept_ids) > 3
     or exists (
       select 1 from unnest(p_concept_ids) cid
       where not exists (
         select 1 from public.concepts c
         where c.id = cid and (q.type = 'photo' or c.kind = 'principle')))
     or cardinality(p_concept_ids) <> (select count(distinct cid) from unnest(p_concept_ids) cid) then
    raise exception 'invalid_concepts';
  end if;
  if not public._valid_marks(p_marks, false) then
    raise exception 'invalid_marks';
  end if;
  if length(effect) > 300 then
    raise exception 'effect_too_long';
  end if;
  if q.type = 'color' and (
       jsonb_typeof(coalesce(p_stage_state -> 'candidates', '[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(p_stage_state -> 'candidates', '[]'::jsonb)) > 3
       or exists (select 1 from jsonb_array_elements(coalesce(p_stage_state -> 'candidates', '[]'::jsonb)) c
                  where not public._valid_colors(c))) then
    raise exception 'invalid_stage_state';
  end if;
  if q.type = 'photo' and p_stage_state is not null then
    raise exception 'invalid_stage_state';
  end if;

  insert into public.answers
    (round_id, student_id, question_id, snapshot, concept_ids, marks, stage_state, effect_text)
  values
    (r.id, s.id, q.id, public._question_view(q) || jsonb_build_object('examples', q.examples),
     p_concept_ids, p_marks,
     case when q.type = 'color' then jsonb_build_object(
       'final', p_stage_state -> 'final',
       'candidates', coalesce(p_stage_state -> 'candidates', '[]'::jsonb)) end,
     effect)
  on conflict (round_id, question_id) do nothing;
  get diagnostics inserted = row_count;

  -- 판의 모든 문항을 답했으면 완주 (그사이 지워진 문항은 빼고 센다)
  if not exists (
    select 1 from unnest(r.question_ids) qid
    join public.bank_questions bq on bq.id = qid
    where not exists (select 1 from public.answers a where a.round_id = r.id and a.question_id = qid)) then
    update public.rounds set finished_at = coalesce(finished_at, now()) where id = r.id;
  end if;

  return jsonb_build_object(
    'already_submitted', inserted = 0,
    'finished', (select finished_at is not null from public.rounds where id = r.id));
end;
$$;

-- 자기 점검 (답한 문항에만)
create function public.student_self_check(
  p_no          text,
  p_name        text,
  p_round_id    uuid,
  p_question_id uuid,
  p_concept     text,
  p_marks       text,
  p_effect      text
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s public.students;
begin
  s := public._find_student(p_no, p_name);
  if p_concept not in ('yes', 'some', 'no') or p_marks not in ('yes', 'some', 'no')
     or p_effect not in ('yes', 'some', 'no') then
    raise exception 'invalid_self_check';
  end if;
  update public.answers
  set self_check = jsonb_build_object('concept', p_concept, 'marks', p_marks, 'effect', p_effect)
  where student_id = s.id and round_id = p_round_id and question_id = p_question_id;
  if not found then
    raise exception 'not_submitted';
  end if;
end;
$$;

-- =============================================================
-- 교사용 함수 (교사 권한으로 실행되어 접근 규칙을 그대로 따른다)
-- =============================================================

-- 문항 저장: 모든 칸을 확인한 뒤 저장하고 '준비됨'으로 바꾼다
create function public.save_bank_question(
  p_id         uuid,
  p_category   text,
  p_prompt     text,
  p_image_path text,
  p_scene      jsonb,
  p_examples   jsonb
)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  q public.bank_questions;
  v_prompt text := btrim(coalesce(p_prompt, ''));
  img text := nullif(btrim(coalesce(p_image_path, '')), '');
  ex jsonb;
  i int := 0;
begin
  select * into q from public.bank_questions where id = p_id;
  if not found then
    raise exception 'question_not_found';
  end if;

  if q.type = 'photo' then
    if p_category is null or p_category not in ('art', 'daily') then
      raise exception 'invalid_category';
    end if;
    if img is null then
      raise exception 'missing_image';
    end if;
    if split_part(img, '/', 1) <> auth.uid()::text then
      raise exception 'invalid_image_path';
    end if;
  else
    if p_scene is null or not public._valid_colors(p_scene -> 'colors') then
      raise exception 'invalid_scene';
    end if;
  end if;
  if v_prompt = '' then
    raise exception 'missing_prompt';
  end if;

  if p_examples is null or jsonb_typeof(p_examples) <> 'array'
     or jsonb_array_length(p_examples) = 0 then
    raise exception 'missing_examples';
  end if;
  if jsonb_array_length(p_examples) > 10 then
    raise exception 'invalid_examples';
  end if;
  for ex in select value from jsonb_array_elements(p_examples) loop
    i := i + 1;
    if jsonb_typeof(ex -> 'concept_ids') <> 'array' or jsonb_array_length(ex -> 'concept_ids') = 0 then
      raise exception 'example_missing_concepts:%', i;
    end if;
    if exists (
      select 1 from jsonb_array_elements_text(ex -> 'concept_ids') cid
      where not exists (select 1 from public.concepts c
                        where c.id = cid and (q.type = 'photo' or c.kind = 'principle'))) then
      raise exception 'example_invalid_concepts:%', i;
    end if;
    if btrim(coalesce(ex ->> 'explanation', '')) = '' then
      raise exception 'example_missing_explanation:%', i;
    end if;
    if q.type = 'photo' and not public._valid_marks(coalesce(ex -> 'marks', '[]'::jsonb), false) then
      raise exception 'example_missing_marks:%', i;
    end if;
  end loop;

  update public.bank_questions set
    category   = case when q.type = 'photo' then p_category end,
    prompt     = v_prompt,
    image_path = case when q.type = 'photo' then img end,
    scene      = case when q.type = 'color' then jsonb_build_object('colors', p_scene -> 'colors') end,
    examples   = (
      select jsonb_agg(jsonb_build_object(
               'concept_ids', e -> 'concept_ids',
               'marks', case when q.type = 'photo' then e -> 'marks' else '[]'::jsonb end,
               'explanation', btrim(e ->> 'explanation')) order by n)
      from jsonb_array_elements(p_examples) with ordinality as t(e, n)),
    ready      = true,
    updated_at = now()
  where id = q.id;
end;
$$;

-- 문항 지우기: 학생 답이 있으면 지우지 않는다(숨기기를 쓴다)
create function public.delete_bank_question(p_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
begin
  if exists (select 1 from public.answers where question_id = p_id) then
    raise exception 'has_submissions';
  end if;
  delete from public.bank_questions where id = p_id;
  if not found then
    raise exception 'question_not_found';
  end if;
end;
$$;

-- =============================================================
-- 권한 정리
-- =============================================================
revoke execute on function public._valid_colors(jsonb) from public;
revoke execute on function public._question_view(public.bank_questions) from public;
revoke execute on function public._find_student(text, text) from public;
revoke execute on function public._student_state(uuid) from public;
revoke execute on function public.student_enter(text, text) from public;
revoke execute on function public.student_state(text, text) from public;
revoke execute on function public.student_set_character(text, text, text) from public;
revoke execute on function public.student_start_round(text, text) from public;
revoke execute on function public.student_submit(text, text, uuid, uuid, text[], jsonb, jsonb, text) from public;
revoke execute on function public.student_self_check(text, text, uuid, uuid, text, text, text) from public;
revoke execute on function public.save_bank_question(uuid, text, text, text, jsonb, jsonb) from public;
revoke execute on function public.delete_bank_question(uuid) from public;

grant execute on function public.student_enter(text, text) to anon, authenticated;
grant execute on function public.student_state(text, text) to anon, authenticated;
grant execute on function public.student_set_character(text, text, text) to anon, authenticated;
grant execute on function public.student_start_round(text, text) to anon, authenticated;
grant execute on function public.student_submit(text, text, uuid, uuid, text[], jsonb, jsonb, text) to anon, authenticated;
grant execute on function public.student_self_check(text, text, uuid, uuid, text, text, text) to anon, authenticated;
grant execute on function public.save_bank_question(uuid, text, text, text, jsonb, jsonb) to authenticated;
grant execute on function public.delete_bank_question(uuid) to authenticated;
grant execute on function public._valid_colors(jsonb) to authenticated;
grant execute on function public._valid_marks(jsonb, boolean) to authenticated;
