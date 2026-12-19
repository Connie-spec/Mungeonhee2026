-- 의상 색 문항: 앱이 그린 팝콘 무대 말고도, 교사가 올린 이미지를 무대로 쓸 수 있다.
-- 교사는 이미지에서 옷 영역(가림판 PNG)을 정하고, 학생은 그 영역의 색을 바꾼다.
--
-- scene 모양
--   {"colors": ["#rrggbb" x5]}                                   팝콘 무대(예전과 같음)
--   {"kind": "image", "image_path": "<교사>/<id>.jpg",
--    "regions": [{"name": "1번 인물 상의", "mask_path": "<교사>/<id>.png"}, ...]}   이미지 무대(옷 1~15개)
--
-- 학생의 색(최종·후보)
--   팝콘 무대: 인물 5명의 색 ["#rrggbb" x5]
--   이미지 무대: 옷마다 색 또는 null(원래 색) — 옷 수와 같은 길이

create function public._valid_scene(s jsonb)
returns boolean
language sql
stable
as $$
  select coalesce(case
    when s is null or jsonb_typeof(s) <> 'object' then false
    when coalesce(s ->> 'kind', 'popcorn') = 'popcorn' then public._valid_colors(s -> 'colors')
    when s ->> 'kind' = 'image' then
      coalesce(s ->> 'image_path', '') ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
      and split_part(s ->> 'image_path', '/', 1) = auth.uid()::text
      and jsonb_typeof(s -> 'regions') = 'array'
      and jsonb_array_length(s -> 'regions') between 1 and 15
      and not exists (
        select 1 from jsonb_array_elements(s -> 'regions') r
        where jsonb_typeof(r) <> 'object'
           or length(btrim(coalesce(r ->> 'name', ''))) not between 1 and 30
           or coalesce(r ->> 'mask_path', '') !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.png$'
           or split_part(r ->> 'mask_path', '/', 1) <> auth.uid()::text)
    else false
  end, false);
$$;

create function public._clean_scene(s jsonb)
returns jsonb
language sql
immutable
as $$
  select case
    when coalesce(s ->> 'kind', 'popcorn') = 'popcorn' then jsonb_build_object('colors', s -> 'colors')
    else jsonb_build_object(
      'kind', 'image',
      'image_path', s ->> 'image_path',
      'regions', (select jsonb_agg(jsonb_build_object('name', btrim(r ->> 'name'), 'mask_path', r ->> 'mask_path') order by n)
                  from jsonb_array_elements(s -> 'regions') with ordinality as t(r, n)))
  end;
$$;

-- 학생이 고른 색이 그 무대에 맞는 모양인지
create function public._valid_scene_colors(scene jsonb, c jsonb)
returns boolean
language sql
immutable
as $$
  select coalesce(case
    when coalesce(scene ->> 'kind', 'popcorn') = 'popcorn' then public._valid_colors(c)
    else jsonb_typeof(c) = 'array'
      and jsonb_array_length(c) = jsonb_array_length(scene -> 'regions')
      and not exists (
        select 1 from jsonb_array_elements(c) x
        where not (jsonb_typeof(x) = 'null' or (jsonb_typeof(x) = 'string' and (x #>> '{}') ~ '^#[0-9a-f]{6}$')))
  end, false);
$$;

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
  if q.type = 'color' and (p_stage_state is null or not public._valid_scene_colors(q.scene, p_stage_state -> 'final')) then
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
                  where not public._valid_scene_colors(q.scene, c))) then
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

create or replace function public.save_bank_question(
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
    if not public._valid_scene(p_scene) then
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
    scene      = case when q.type = 'color' then public._clean_scene(p_scene) end,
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

revoke execute on function public._valid_scene(jsonb) from public;
revoke execute on function public._clean_scene(jsonb) from public;
revoke execute on function public._valid_scene_colors(jsonb, jsonb) from public;
grant execute on function public._valid_scene(jsonb) to authenticated;
grant execute on function public._clean_scene(jsonb) to authenticated;
