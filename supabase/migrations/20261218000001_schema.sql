-- =============================================================
-- 일상과 예술에서 만나는 조형 요소와 원리 · 데이터베이스 구조
-- 표 7개: concepts, classes, questions, question_versions,
--         example_answers, students, submissions
--
-- 접근 원칙
--  * 교사(구글 로그인 = authenticated)는 자기 수업과 그 수업의 데이터만 다룬다.
--  * 학생은 로그인 계정이 없다. 표에 직접 접근하지 못하고,
--    수업 코드 + 식별값을 받는 student_* 함수로만 읽고 쓴다.
--  * 문항 내용은 question_versions에 버전으로 쌓이고 고칠 수 없다.
--    제출은 학생이 실제로 본 버전을 가리키므로, 수업을 복제·수정해도
--    이전 반 제출은 원래 문항에 연결된 채 남는다.
--  * 교사 미리보기 응답은 서버에 저장하지 않는다(화면에서만 처리).
-- =============================================================

-- -------------------------------------------------------------
-- 1. 개념 (조형 요소 9 + 조형 원리 13)
-- -------------------------------------------------------------
create table public.concepts (
  id          text primary key,
  kind        text not null check (kind in ('element', 'principle')),
  name        text not null unique,
  description text not null,
  example     text not null,
  sort_order  int  not null
);

-- -------------------------------------------------------------
-- 2. 수업
-- -------------------------------------------------------------
create table public.classes (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title           text not null check (length(btrim(title)) between 1 and 100),
  code            text not null unique,
  status          text not null default 'draft' check (status in ('draft', 'published')),
  source_class_id uuid references public.classes (id) on delete set null,
  created_at      timestamptz not null default now(),
  published_at    timestamptz
);
create index classes_owner_idx on public.classes (owner_id);

-- 헷갈리는 글자(0/O, 1/I)를 뺀 6자리 수업 코드
create function public.generate_class_code()
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
begin
  loop
    candidate := '';
    for i in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.classes where code = candidate);
  end loop;
  return candidate;
end;
$$;

alter table public.classes alter column code set default public.generate_class_code();

-- -------------------------------------------------------------
-- 3. 문항 (수업 안의 자리: 차시, 필수·도전, 순서)
-- -------------------------------------------------------------
create table public.questions (
  id                 uuid primary key default gen_random_uuid(),
  class_id           uuid not null references public.classes (id) on delete cascade,
  lesson             smallint not null check (lesson in (1, 2)),
  kind               text not null check (kind in ('required', 'challenge')),
  sort_order         int  not null default 0,
  current_version_id uuid,
  created_at         timestamptz not null default now()
);
create index questions_class_idx on public.questions (class_id);

-- -------------------------------------------------------------
-- 4. 문항 버전 (학생이 보는 내용. 만든 뒤에는 고칠 수 없다)
--    1차시: 사진 + 편(예술 작품편 art / 일상생활편 daily)
--    2차시: 앱이 제공하는 무대 장면(색 color / 배치 layout)
-- -------------------------------------------------------------
create table public.question_versions (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  prompt      text not null check (length(btrim(prompt)) between 1 and 500),
  image_path  text,
  category    text check (category in ('art', 'daily')),
  stage_scene jsonb check (stage_scene is null or stage_scene ->> 'type' in ('color', 'layout')),
  created_at  timestamptz not null default now()
);
create index question_versions_question_idx on public.question_versions (question_id);

alter table public.questions
  add constraint questions_current_version_fk
  foreign key (current_version_id) references public.question_versions (id) on delete set null;

-- 버전 내용이 문항의 차시와 맞는지 확인
create function public.check_question_version()
returns trigger
language plpgsql
as $$
declare
  q_lesson smallint;
begin
  select lesson into q_lesson from public.questions where id = new.question_id;
  if q_lesson = 1 and (new.image_path is null or new.category is null or new.stage_scene is not null) then
    raise exception 'lesson1_needs_image_and_category';
  end if;
  if q_lesson = 2 and (new.stage_scene is null or new.image_path is not null or new.category is not null) then
    raise exception 'lesson2_needs_stage_scene';
  end if;
  return new;
end;
$$;

create trigger question_versions_check
  before insert on public.question_versions
  for each row execute function public.check_question_version();

-- 현재 버전은 반드시 그 문항의 버전이어야 한다
create function public.check_current_version()
returns trigger
language plpgsql
as $$
begin
  if new.current_version_id is not null and not exists (
    select 1 from public.question_versions
    where id = new.current_version_id and question_id = new.id
  ) then
    raise exception 'current_version_mismatch';
  end if;
  return new;
end;
$$;

create trigger questions_current_version_check
  before insert or update of current_version_id on public.questions
  for each row execute function public.check_current_version();

-- -------------------------------------------------------------
-- 5. 예시 답변 (한 문항 버전에 여러 해석)
--    marks: [{x, y, panel?}]  x, y는 이미지 기준 0~1 비율
-- -------------------------------------------------------------
create table public.example_answers (
  id                  uuid primary key default gen_random_uuid(),
  question_version_id uuid not null references public.question_versions (id) on delete cascade,
  concept_ids         text[] not null default '{}',
  marks               jsonb  not null default '[]'::jsonb,
  explanation         text   not null check (length(btrim(explanation)) between 1 and 500),
  sort_order          int    not null default 0
);
create index example_answers_version_idx on public.example_answers (question_version_id);

-- -------------------------------------------------------------
-- 6. 학생 (교사가 정한 식별값)
-- -------------------------------------------------------------
create table public.students (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  student_key text not null check (length(student_key) between 1 and 40 and student_key = btrim(student_key)),
  character   text check (character in ('girl', 'boy')),
  created_at  timestamptz not null default now(),
  unique (class_id, student_key)
);

-- -------------------------------------------------------------
-- 7. 제출 (학생 1명 × 문항 1개 = 1행 → 다시 보내도 중복 집계 없음)
-- -------------------------------------------------------------
create table public.submissions (
  id                  uuid primary key default gen_random_uuid(),
  student_id          uuid not null references public.students (id) on delete cascade,
  question_id         uuid not null references public.questions (id) on delete cascade,
  question_version_id uuid not null references public.question_versions (id) on delete cascade,
  concept_ids         text[] not null,
  marks               jsonb  not null,
  stage_state         jsonb,
  effect_text         text   not null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (student_id, question_id)
);
create index submissions_question_idx on public.submissions (question_id);
create index submissions_version_idx on public.submissions (question_version_id);

-- 제출이 있는 문항이나 문항 버전은 하나씩 지울 수 없다(학생 기록 보호).
-- 수업 전체를 지울 때(연쇄 삭제)는 제출과 함께 지워진다.
create function public.protect_submitted_questions()
returns trigger
language plpgsql
as $$
begin
  if pg_trigger_depth() = 1 and exists (
    select 1 from public.submissions s
    where (tg_table_name = 'questions' and s.question_id = old.id)
       or (tg_table_name = 'question_versions' and s.question_version_id = old.id)
  ) then
    raise exception 'has_submissions';
  end if;
  return old;
end;
$$;

create trigger questions_protect_submitted
  before delete on public.questions
  for each row execute function public.protect_submitted_questions();

create trigger question_versions_protect_submitted
  before delete on public.question_versions
  for each row execute function public.protect_submitted_questions();

-- =============================================================
-- 소유 확인 도우미 (접근 규칙에서 사용)
-- =============================================================
create function public.is_class_owner(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.classes where id = p_class_id and owner_id = auth.uid());
$$;

create function public.is_question_owner(p_question_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.questions q join public.classes c on c.id = q.class_id
    where q.id = p_question_id and c.owner_id = auth.uid()
  );
$$;

create function public.is_version_owner(p_version_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.question_versions v
    join public.questions q on q.id = v.question_id
    join public.classes c on c.id = q.class_id
    where v.id = p_version_id and c.owner_id = auth.uid()
  );
$$;

create function public.is_student_owner(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.students s join public.classes c on c.id = s.class_id
    where s.id = p_student_id and c.owner_id = auth.uid()
  );
$$;

-- =============================================================
-- 접근 규칙 (Row Level Security)
-- =============================================================
alter table public.concepts          enable row level security;
alter table public.classes           enable row level security;
alter table public.questions         enable row level security;
alter table public.question_versions enable row level security;
alter table public.example_answers   enable row level security;
alter table public.students          enable row level security;
alter table public.submissions       enable row level security;

create policy concepts_read on public.concepts
  for select to anon, authenticated using (true);

create policy classes_owner on public.classes
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy questions_owner on public.questions
  for all to authenticated
  using (public.is_class_owner(class_id))
  with check (public.is_class_owner(class_id));

-- 버전은 읽기·추가·삭제만 (수정 없음). 제출이 있는 버전은 지울 수 없다(protect_submitted_questions).
create policy versions_owner_select on public.question_versions
  for select to authenticated using (public.is_question_owner(question_id));
create policy versions_owner_insert on public.question_versions
  for insert to authenticated with check (public.is_question_owner(question_id));
create policy versions_owner_delete on public.question_versions
  for delete to authenticated using (public.is_question_owner(question_id));

create policy examples_owner on public.example_answers
  for all to authenticated
  using (public.is_version_owner(question_version_id))
  with check (public.is_version_owner(question_version_id));

create policy students_owner on public.students
  for all to authenticated
  using (public.is_class_owner(class_id))
  with check (public.is_class_owner(class_id));

-- 교사는 자기 수업 제출을 읽기만 한다. 학생 제출은 student_submit 함수로만 들어온다.
create policy submissions_owner_select on public.submissions
  for select to authenticated using (public.is_student_owner(student_id));

-- =============================================================
-- 학생용 함수 (수업 코드 + 식별값으로 확인)
-- 오류 코드는 화면에서 한국어 안내로 바꾼다.
-- =============================================================

-- 공개된 수업의 학생을 찾는다. 코드나 식별값이 틀리면 같은 오류를 낸다.
create function public._find_student(p_code text, p_key text)
returns public.students
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s public.students;
begin
  select st.* into s
  from public.students st
  join public.classes c on c.id = st.class_id
  where c.code = upper(btrim(p_code))
    and c.status = 'published'
    and st.student_key = btrim(p_key);
  if not found then
    raise exception 'invalid_login';
  end if;
  return s;
end;
$$;

-- 필수 문항 진행 상황
create function public._student_progress(p_student_id uuid, p_class_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with req as (
    select q.id from public.questions q
    where q.class_id = p_class_id and q.kind = 'required' and q.current_version_id is not null
  )
  select jsonb_build_object(
    'required_total', (select count(*) from req),
    'required_done',  (select count(*) from public.submissions s
                       where s.student_id = p_student_id and s.question_id in (select id from req)),
    'completed',      (select count(*) from req) > 0 and not exists (
                        select 1 from req
                        where not exists (select 1 from public.submissions s
                                          where s.student_id = p_student_id and s.question_id = req.id))
  );
$$;

-- 입장 / 다시 입장: 수업, 캐릭터, 문항, 내 제출, 진행 상황을 한 번에 돌려준다.
-- 예시 답변은 그 문항을 제출한 뒤에만 보인다.
create function public.student_enter(p_code text, p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s public.students;
  c public.classes;
begin
  s := public._find_student(p_code, p_key);
  select * into c from public.classes where id = s.class_id;

  return jsonb_build_object(
    'class',    jsonb_build_object('id', c.id, 'title', c.title),
    'student',  jsonb_build_object('id', s.id, 'key', s.student_key, 'character', s.character),
    'progress', public._student_progress(s.id, c.id),
    'questions', coalesce((
      select jsonb_agg(item order by (q.kind = 'challenge'), q.lesson, q.sort_order, q.created_at)
      from public.questions q
      left join public.submissions sub on sub.question_id = q.id and sub.student_id = s.id
      join public.question_versions v on v.id = coalesce(sub.question_version_id, q.current_version_id)
      cross join lateral (
        select jsonb_build_object(
          'id', q.id,
          'lesson', q.lesson,
          'kind', q.kind,
          'version', jsonb_build_object(
            'id', v.id, 'prompt', v.prompt, 'image_path', v.image_path,
            'category', v.category, 'stage_scene', v.stage_scene),
          'submission', case when sub.id is null then null else jsonb_build_object(
            'concept_ids', to_jsonb(sub.concept_ids), 'marks', sub.marks,
            'stage_state', sub.stage_state, 'effect_text', sub.effect_text,
            'updated_at', sub.updated_at) end,
          'examples', case when sub.id is null then '[]'::jsonb else coalesce((
            select jsonb_agg(jsonb_build_object(
                     'concept_ids', to_jsonb(e.concept_ids), 'marks', e.marks,
                     'explanation', e.explanation) order by e.sort_order)
            from public.example_answers e where e.question_version_id = v.id), '[]'::jsonb) end
        ) as item
      ) x
      where q.class_id = c.id and q.current_version_id is not null
    ), '[]'::jsonb)
  );
end;
$$;

create function public.student_set_character(p_code text, p_key text, p_character text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s public.students;
begin
  if p_character not in ('girl', 'boy') then
    raise exception 'invalid_character';
  end if;
  s := public._find_student(p_code, p_key);
  update public.students set character = p_character where id = s.id;
end;
$$;

-- 근거 표시 확인: 1~30개, x·y는 0~1, 2차시는 panel(before/after) 필요
create function public._valid_marks(p_marks jsonb, p_need_panel boolean)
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

-- 답안 제출. 같은 문항을 다시 보내면 덮어쓴다(완료 수 중복 없음).
create function public.student_submit(
  p_code                text,
  p_key                 text,
  p_question_id         uuid,
  p_question_version_id uuid,
  p_concept_ids         text[],
  p_marks               jsonb,
  p_stage_state         jsonb,
  p_effect_text         text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s public.students;
  q public.questions;
  effect text := btrim(coalesce(p_effect_text, ''));
begin
  s := public._find_student(p_code, p_key);

  select * into q from public.questions
  where id = p_question_id and class_id = s.class_id and current_version_id is not null;
  if not found or not exists (
    select 1 from public.question_versions
    where id = p_question_version_id and question_id = q.id
  ) then
    raise exception 'question_not_found';
  end if;

  -- 도전 문항은 필수 문항을 모두 마친 뒤에만
  if q.kind = 'challenge'
     and not (public._student_progress(s.id, s.class_id) ->> 'completed')::boolean then
    raise exception 'challenge_locked';
  end if;

  -- 빠진 항목 안내
  if p_concept_ids is null or cardinality(p_concept_ids) = 0 then
    raise exception 'missing_concepts';
  end if;
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) = 0 then
    raise exception 'missing_marks';
  end if;
  if effect = '' then
    raise exception 'missing_effect';
  end if;

  -- 내용 확인
  if cardinality(p_concept_ids) > 5
     or exists (
       select 1 from unnest(p_concept_ids) cid
       where not exists (
         select 1 from public.concepts c
         where c.id = cid and (q.lesson = 1 or c.kind = 'principle')))
     or cardinality(p_concept_ids) <> (select count(distinct cid) from unnest(p_concept_ids) cid) then
    raise exception 'invalid_concepts';
  end if;
  if not public._valid_marks(p_marks, q.lesson = 2) then
    raise exception 'invalid_marks';
  end if;
  if length(effect) > 300 then
    raise exception 'effect_too_long';
  end if;
  if q.lesson = 2 and (p_stage_state is null or jsonb_typeof(p_stage_state) <> 'object') then
    raise exception 'missing_stage_state';
  end if;
  if q.lesson = 1 and p_stage_state is not null then
    raise exception 'unexpected_stage_state';
  end if;

  insert into public.submissions as sub
    (student_id, question_id, question_version_id, concept_ids, marks, stage_state, effect_text)
  values
    (s.id, q.id, p_question_version_id, p_concept_ids, p_marks, p_stage_state, effect)
  on conflict (student_id, question_id) do update set
    question_version_id = excluded.question_version_id,
    concept_ids         = excluded.concept_ids,
    marks               = excluded.marks,
    stage_state         = excluded.stage_state,
    effect_text         = excluded.effect_text,
    updated_at          = now();

  return public._student_progress(s.id, s.class_id);
end;
$$;

-- =============================================================
-- 교사용 함수: 수업 복제
-- 문항의 현재 버전과 예시 답변을 새 버전으로 복사한다. 학생·제출은 복사하지 않는다.
-- 새 수업은 '준비 중(draft)' 상태와 새 수업 코드로 시작한다.
-- =============================================================
create function public.clone_class(p_class_id uuid, p_title text default null)
returns uuid
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  src public.classes;
  new_class_id uuid;
  q public.questions;
  new_q_id uuid;
  new_v_id uuid;
begin
  select * into src from public.classes where id = p_class_id and owner_id = auth.uid();
  if not found then
    raise exception 'class_not_found';
  end if;

  insert into public.classes (owner_id, title, source_class_id)
  values (auth.uid(), coalesce(nullif(btrim(p_title), ''), src.title || ' (복제)'), src.id)
  returning id into new_class_id;

  for q in select * from public.questions where class_id = src.id order by lesson, sort_order loop
    insert into public.questions (class_id, lesson, kind, sort_order)
    values (new_class_id, q.lesson, q.kind, q.sort_order)
    returning id into new_q_id;

    if q.current_version_id is not null then
      insert into public.question_versions (question_id, prompt, image_path, category, stage_scene)
      select new_q_id, prompt, image_path, category, stage_scene
      from public.question_versions where id = q.current_version_id
      returning id into new_v_id;

      insert into public.example_answers (question_version_id, concept_ids, marks, explanation, sort_order)
      select new_v_id, concept_ids, marks, explanation, sort_order
      from public.example_answers where question_version_id = q.current_version_id;

      update public.questions set current_version_id = new_v_id where id = new_q_id;
    end if;
  end loop;

  return new_class_id;
end;
$$;

-- =============================================================
-- 권한 정리
-- 학생(anon)은 개념 풀이만 직접 읽고, 나머지는 student_* 함수로만.
-- =============================================================
revoke all on all tables in schema public from anon, authenticated;
grant select on public.concepts to anon, authenticated;
grant select, insert, update, delete on public.classes, public.questions,
  public.example_answers, public.students to authenticated;
grant select, insert, delete on public.question_versions to authenticated;
grant select on public.submissions to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.student_enter(text, text) to anon, authenticated;
grant execute on function public.student_set_character(text, text, text) to anon, authenticated;
grant execute on function public.student_submit(text, text, uuid, uuid, text[], jsonb, jsonb, text) to anon, authenticated;
grant execute on function public.clone_class(uuid, text) to authenticated;
grant execute on function public.generate_class_code() to authenticated;
grant execute on function public.is_class_owner(uuid) to authenticated;
grant execute on function public.is_question_owner(uuid) to authenticated;
grant execute on function public.is_version_owner(uuid) to authenticated;
grant execute on function public.is_student_owner(uuid) to authenticated;
grant execute on function public.check_question_version() to authenticated;
grant execute on function public.check_current_version() to authenticated;
grant execute on function public.protect_submitted_questions() to authenticated;
