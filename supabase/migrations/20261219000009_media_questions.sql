-- 사진·영상 문항: 사진 말고도 GIF, 짧은 MP4, 유튜브 링크를 자료로 쓸 수 있다.
-- 학생은 자료를 보고, 근거 표시는 '대표 장면'(image_path, 늘 정지 사진) 위에 한다.
-- 그리고 의상 색 문항에서도 조형 요소를 고를 수 있게 한다.
--
-- media 모양
--   null                                   그냥 사진
--   {"kind":"gif","path":"<교사>/<id>.gif"}
--   {"kind":"mp4","path":"<교사>/<id>.mp4"}
--   {"kind":"youtube","id":"<11자>","start":초|null,"end":초|null}

-- 1. 파일 저장: GIF와 MP4도 받는다(한 파일 4MB까지 그대로)
alter table public.question_images drop constraint if exists question_images_path_check;
alter table public.question_images drop constraint if exists question_images_content_type_check;
alter table public.question_images add constraint question_images_path_check
  check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4)$');
alter table public.question_images add constraint question_images_content_type_check
  check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4'));

-- 2. 문항에 자료(media) 칸
alter table public.bank_questions add column media jsonb;
alter table public.bank_questions add constraint bank_questions_media_type_check
  check (media is null or type = 'photo');

create function public._valid_media(m jsonb)
returns boolean
language sql
stable
as $$
  select case
    when m is null or jsonb_typeof(m) = 'null' then true
    when jsonb_typeof(m) <> 'object' then false
    when m ->> 'kind' in ('gif', 'mp4') then
      coalesce(m ->> 'path', '') ~ ('^[0-9a-f-]{36}/[0-9a-f-]{36}\.' || (m ->> 'kind') || '$')
      and split_part(m ->> 'path', '/', 1) = auth.uid()::text
    when m ->> 'kind' = 'youtube' then
      coalesce(m ->> 'id', '') ~ '^[A-Za-z0-9_-]{11}$'
      and (m -> 'start' is null or jsonb_typeof(m -> 'start') = 'null'
           or (jsonb_typeof(m -> 'start') = 'number' and (m ->> 'start')::numeric between 0 and 43200))
      and (m -> 'end' is null or jsonb_typeof(m -> 'end') = 'null'
           or (jsonb_typeof(m -> 'end') = 'number' and (m ->> 'end')::numeric between 1 and 43200
               and (m ->> 'end')::numeric > coalesce((m ->> 'start')::numeric, 0)))
    else false
  end;
$$;

-- 필요한 칸만 남긴다
create function public._clean_media(m jsonb)
returns jsonb
language sql
immutable
as $$
  select case
    when m is null or jsonb_typeof(m) = 'null' then null
    when m ->> 'kind' in ('gif', 'mp4') then jsonb_build_object('kind', m ->> 'kind', 'path', m ->> 'path')
    else jsonb_build_object('kind', 'youtube', 'id', m ->> 'id',
           'start', case when jsonb_typeof(m -> 'start') = 'number' then to_jsonb(floor((m ->> 'start')::numeric)::int) end,
           'end',   case when jsonb_typeof(m -> 'end') = 'number' then to_jsonb(floor((m ->> 'end')::numeric)::int) end)
  end;
$$;

-- 3. 학생에게 보이는 문항 내용(답할 때 snapshot 에도 들어간다)에 자료를 더한다
create or replace function public._question_view(q public.bank_questions)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'type', q.type, 'category', q.category, 'prompt', q.prompt,
    'image_path', q.image_path, 'scene', q.scene, 'media', q.media);
$$;

-- 4. 학생 제출: 의상 색 문항도 조형 요소를 고를 수 있다
create or replace function public.student_submit(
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

  -- 개념 1~3개, 중복 없음
  if cardinality(p_concept_ids) > 3
     or exists (
       select 1 from unnest(p_concept_ids) cid
       where not exists (
         select 1 from public.concepts c
         where c.id = cid))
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

-- 5. 문항 저장: 자료(media)를 함께 받는다
drop function public.save_bank_question(uuid, text, text, text, jsonb, jsonb);
create function public.save_bank_question(
  p_id         uuid,
  p_category   text,
  p_prompt     text,
  p_image_path text,
  p_scene      jsonb,
  p_examples   jsonb,
  p_media      jsonb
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
    if split_part(img, '/', 1) <> auth.uid()::text or img !~ '\.(jpg|png|webp)$' then
      raise exception 'invalid_image_path';
    end if;
    if not public._valid_media(p_media) then
      raise exception 'invalid_media';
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
                        where c.id = cid)) then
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
    media      = case when q.type = 'photo' then public._clean_media(p_media) end,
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

revoke execute on function public._valid_media(jsonb) from public;
revoke execute on function public._clean_media(jsonb) from public;
revoke execute on function public.save_bank_question(uuid, text, text, text, jsonb, jsonb, jsonb) from public;
grant execute on function public._valid_media(jsonb) to authenticated;
grant execute on function public._clean_media(jsonb) to authenticated;
grant execute on function public.save_bank_question(uuid, text, text, text, jsonb, jsonb, jsonb) to authenticated;
