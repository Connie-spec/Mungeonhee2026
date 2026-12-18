-- =============================================================
-- 2단계: 교사 화면용 구조와 함수
--  * questions.slot_type: 칸의 종류 (1차시 art/daily, 2차시 color/layout)
--  * create_class: 새 수업 + 기본 10칸
--  * save_question: 문항 내용(질문, 사진 또는 장면, 예시 답변)을 새 버전으로 저장
--  * class_publish_issues / publish_class / unpublish_class: 공개 전 점검과 공개
--  * add_students, move_question
-- 모든 함수는 호출한 교사의 권한(security invoker)으로 실행되어 접근 규칙을 그대로 따른다.
-- =============================================================

alter table public.questions add column slot_type text;
update public.questions q set slot_type = coalesce(
  (select coalesce(v.category, v.stage_scene ->> 'type') from public.question_versions v where v.id = q.current_version_id),
  case when q.lesson = 1 then 'art' else 'color' end);
alter table public.questions alter column slot_type set not null;
alter table public.questions add constraint questions_slot_type_check check (
  (lesson = 1 and slot_type in ('art', 'daily')) or (lesson = 2 and slot_type in ('color', 'layout')));

-- -------------------------------------------------------------
-- 새 수업 + 기본 10칸
-- 1차시 필수: 예술 2, 일상 2 / 2차시 필수: 색 2, 배치 2 / 도전: 1차시 예술 1, 2차시 색 1
-- -------------------------------------------------------------
create function public.create_class(p_title text)
returns uuid
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  insert into public.classes (title) values (btrim(p_title)) returning id into new_id;
  insert into public.questions (class_id, lesson, kind, slot_type, sort_order) values
    (new_id, 1, 'required',  'art',    1),
    (new_id, 1, 'required',  'art',    2),
    (new_id, 1, 'required',  'daily',  3),
    (new_id, 1, 'required',  'daily',  4),
    (new_id, 2, 'required',  'color',  1),
    (new_id, 2, 'required',  'color',  2),
    (new_id, 2, 'required',  'layout', 3),
    (new_id, 2, 'required',  'layout', 4),
    (new_id, 1, 'challenge', 'art',    1),
    (new_id, 2, 'challenge', 'color',  2);
  return new_id;
end;
$$;

-- -------------------------------------------------------------
-- 문항 저장
-- p_examples: [{concept_ids: [...], marks: [{x,y,panel?}], explanation: "..."}]
-- 내용이 현재 버전과 같으면 새 버전을 만들지 않는다.
-- -------------------------------------------------------------
create function public.save_question(
  p_question_id uuid,
  p_slot_type   text,
  p_prompt      text,
  p_image_path  text,
  p_examples    jsonb
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  q public.questions;
  prompt text := btrim(coalesce(p_prompt, ''));
  new_category text;
  new_scene jsonb;
  new_image text;
  ex jsonb;
  cur jsonb;
  incoming jsonb;
  new_v uuid;
  i int := 0;
begin
  select * into q from public.questions where id = p_question_id;
  if not found then
    raise exception 'question_not_found';
  end if;

  if (q.lesson = 1 and p_slot_type not in ('art', 'daily'))
     or (q.lesson = 2 and p_slot_type not in ('color', 'layout')) then
    raise exception 'invalid_slot_type';
  end if;
  if prompt = '' then
    raise exception 'missing_prompt';
  end if;

  if q.lesson = 1 then
    new_image := nullif(btrim(coalesce(p_image_path, '')), '');
    if new_image is null then
      raise exception 'missing_image';
    end if;
    -- 사진은 본인 폴더에 올린 것만
    if split_part(new_image, '/', 1) <> auth.uid()::text then
      raise exception 'invalid_image_path';
    end if;
    new_category := p_slot_type;
  else
    new_scene := jsonb_build_object('type', p_slot_type);
  end if;

  if p_examples is null or jsonb_typeof(p_examples) <> 'array' or jsonb_array_length(p_examples) > 10 then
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
                        where c.id = cid and (q.lesson = 1 or c.kind = 'principle'))) then
      raise exception 'example_invalid_concepts:%', i;
    end if;
    if btrim(coalesce(ex ->> 'explanation', '')) = '' then
      raise exception 'example_missing_explanation:%', i;
    end if;
    -- 1차시 예시는 근거 위치가 1개 이상. 2차시 예시 위치는 4단계(무대)에서 붙인다.
    if q.lesson = 1 and not public._valid_marks(coalesce(ex -> 'marks', '[]'::jsonb), false) then
      raise exception 'example_missing_marks:%', i;
    end if;
    if q.lesson = 2 and jsonb_array_length(coalesce(ex -> 'marks', '[]'::jsonb)) > 0
       and not public._valid_marks(ex -> 'marks', true) then
      raise exception 'example_invalid_marks:%', i;
    end if;
  end loop;

  -- 바뀐 것이 없으면 그대로 둔다
  incoming := jsonb_build_object(
    'prompt', prompt, 'image_path', new_image, 'category', new_category, 'stage_scene', new_scene,
    'examples', coalesce((
      select jsonb_agg(jsonb_build_object(
               'concept_ids', e -> 'concept_ids',
               'marks', coalesce(e -> 'marks', '[]'::jsonb),
               'explanation', btrim(e ->> 'explanation')) order by n)
      from jsonb_array_elements(p_examples) with ordinality as t(e, n)), '[]'::jsonb));
  if q.current_version_id is not null then
    select jsonb_build_object(
      'prompt', v.prompt, 'image_path', v.image_path, 'category', v.category, 'stage_scene', v.stage_scene,
      'examples', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'concept_ids', to_jsonb(e.concept_ids), 'marks', e.marks, 'explanation', e.explanation)
                 order by e.sort_order)
        from public.example_answers e where e.question_version_id = v.id), '[]'::jsonb))
    into cur
    from public.question_versions v where v.id = q.current_version_id;
    if cur = incoming and q.slot_type = p_slot_type then
      return q.current_version_id;
    end if;
  end if;

  insert into public.question_versions (question_id, prompt, image_path, category, stage_scene)
  values (q.id, prompt, new_image, new_category, new_scene)
  returning id into new_v;

  insert into public.example_answers (question_version_id, concept_ids, marks, explanation, sort_order)
  select new_v,
         array(select jsonb_array_elements_text(e -> 'concept_ids')),
         coalesce(e -> 'marks', '[]'::jsonb),
         btrim(e ->> 'explanation'),
         n
  from jsonb_array_elements(p_examples) with ordinality as t(e, n);

  update public.questions set current_version_id = new_v, slot_type = p_slot_type where id = q.id;
  return new_v;
end;
$$;

-- -------------------------------------------------------------
-- 칸 순서 바꾸기: 같은 차시·같은 구분(필수/도전) 안에서 위(-1) 또는 아래(+1)
-- -------------------------------------------------------------
create function public.move_question(p_question_id uuid, p_direction int)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  q public.questions;
  other public.questions;
begin
  select * into q from public.questions where id = p_question_id;
  if not found then
    raise exception 'question_not_found';
  end if;

  -- 순서 번호를 1, 2, 3...으로 정리한 뒤 이웃과 맞바꾼다
  with ranked as (
    select id, row_number() over (order by sort_order, created_at, id) as rn
    from public.questions
    where class_id = q.class_id and lesson = q.lesson and kind = q.kind
  )
  update public.questions t set sort_order = ranked.rn from ranked where t.id = ranked.id;

  select * into q from public.questions where id = p_question_id;
  select * into other from public.questions
  where class_id = q.class_id and lesson = q.lesson and kind = q.kind
    and sort_order = q.sort_order + sign(p_direction)::int;
  if not found then
    return;
  end if;
  update public.questions set sort_order = other.sort_order where id = q.id;
  update public.questions set sort_order = q.sort_order where id = other.id;
end;
$$;

-- -------------------------------------------------------------
-- 학생 여러 명 등록 (이미 있는 식별값은 건너뜀). 새로 등록한 수를 돌려준다.
-- -------------------------------------------------------------
create function public.add_students(p_class_id uuid, p_keys text[])
returns int
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  added int;
begin
  if not public.is_class_owner(p_class_id) then
    raise exception 'class_not_found';
  end if;
  if exists (select 1 from unnest(p_keys) k where length(btrim(k)) > 40) then
    raise exception 'student_key_too_long';
  end if;
  insert into public.students (class_id, student_key)
  select distinct p_class_id, btrim(k) from unnest(p_keys) k where btrim(k) <> ''
  on conflict (class_id, student_key) do nothing;
  get diagnostics added = row_count;
  return added;
end;
$$;

-- -------------------------------------------------------------
-- 공개 전 점검: 문제 목록을 돌려준다(빈 목록이면 공개 가능)
-- -------------------------------------------------------------
create function public.class_publish_issues(p_class_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with req as (
    select q.*, row_number() over (partition by q.lesson order by q.sort_order, q.created_at) as no
    from public.questions q
    where q.class_id = p_class_id and q.kind = 'required'
  ),
  issues as (
    select 1 as ord, 0 as lesson, 0 as no, 'no_required' as code
    where not exists (select 1 from req)
    union all
    select 2, req.lesson, req.no, 'not_saved' from req where req.current_version_id is null
    union all
    select 3, req.lesson, req.no, 'no_example' from req
    where req.current_version_id is not null
      and not exists (select 1 from public.example_answers e where e.question_version_id = req.current_version_id)
    union all
    select 4, 0, 0, 'no_students'
    where not exists (select 1 from public.students s where s.class_id = p_class_id)
  )
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'lesson', lesson, 'no', no)
                            order by ord, lesson, no), '[]'::jsonb)
  from issues;
$$;

create function public.publish_class(p_class_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
begin
  if not public.is_class_owner(p_class_id) then
    raise exception 'class_not_found';
  end if;
  if jsonb_array_length(public.class_publish_issues(p_class_id)) > 0 then
    raise exception 'publish_blocked';
  end if;
  update public.classes
  set status = 'published', published_at = coalesce(published_at, now())
  where id = p_class_id;
end;
$$;

create function public.unpublish_class(p_class_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
begin
  if not public.is_class_owner(p_class_id) then
    raise exception 'class_not_found';
  end if;
  update public.classes set status = 'draft' where id = p_class_id;
end;
$$;

-- -------------------------------------------------------------
-- 수업 복제도 칸 종류를 함께 복사하도록 바꾼다
-- -------------------------------------------------------------
create or replace function public.clone_class(p_class_id uuid, p_title text default null)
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
    insert into public.questions (class_id, lesson, kind, slot_type, sort_order)
    values (new_class_id, q.lesson, q.kind, q.slot_type, q.sort_order)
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

-- 수업 코드는 교사가 바꿀 수 없다
create function public.keep_class_code()
returns trigger
language plpgsql
as $$
begin
  if new.code <> old.code and current_user in ('anon', 'authenticated') then
    raise exception 'class_code_locked';
  end if;
  return new;
end;
$$;

create trigger classes_keep_code
  before update of code on public.classes
  for each row execute function public.keep_class_code();

revoke execute on function public.create_class(text) from public, anon;
revoke execute on function public.save_question(uuid, text, text, text, jsonb) from public, anon;
revoke execute on function public.move_question(uuid, int) from public, anon;
revoke execute on function public.add_students(uuid, text[]) from public, anon;
revoke execute on function public.class_publish_issues(uuid) from public, anon;
revoke execute on function public.publish_class(uuid) from public, anon;
revoke execute on function public.unpublish_class(uuid) from public, anon;
revoke execute on function public.keep_class_code() from public, anon;

grant execute on function public.create_class(text) to authenticated;
grant execute on function public.save_question(uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.move_question(uuid, int) to authenticated;
grant execute on function public.add_students(uuid, text[]) to authenticated;
grant execute on function public.class_publish_issues(uuid) to authenticated;
grant execute on function public.publish_class(uuid) to authenticated;
grant execute on function public.unpublish_class(uuid) to authenticated;
grant execute on function public.keep_class_code() to authenticated;
grant execute on function public._valid_marks(jsonb, boolean) to authenticated;
