-- =============================================================
-- 3단계: 학생 화면용 변경
--  * 개념은 1~3개
--  * 제출은 문항마다 한 번만(제출한 답은 보기만). 같은 답이 다시 전송되면
--    오류 없이 '이미 제출됨'으로 돌려준다(완료 수는 그대로).
--  * 자기 점검 3항목(개념 / 근거 표시 / 효과 설명)을 그렇다·조금·아니다로 저장
-- =============================================================

alter table public.submissions add column self_check jsonb
  check (self_check is null or (
    jsonb_typeof(self_check) = 'object'
    and self_check ->> 'concept' in ('yes', 'some', 'no')
    and self_check ->> 'marks'   in ('yes', 'some', 'no')
    and self_check ->> 'effect'  in ('yes', 'some', 'no')));

-- -------------------------------------------------------------
-- 입장: 문항 칸 종류(slot_type)와 자기 점검도 함께 돌려준다
-- -------------------------------------------------------------
create or replace function public.student_enter(p_code text, p_key text)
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
          'slot_type', q.slot_type,
          'version', jsonb_build_object(
            'id', v.id, 'prompt', v.prompt, 'image_path', v.image_path,
            'category', v.category, 'stage_scene', v.stage_scene),
          'submission', case when sub.id is null then null else jsonb_build_object(
            'concept_ids', to_jsonb(sub.concept_ids), 'marks', sub.marks,
            'stage_state', sub.stage_state, 'effect_text', sub.effect_text,
            'self_check', sub.self_check, 'created_at', sub.created_at) end,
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

-- -------------------------------------------------------------
-- 제출: 한 번만. 돌려주는 값에 already_submitted(이미 제출됨) 추가
-- -------------------------------------------------------------
create or replace function public.student_submit(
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
  inserted int;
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

  -- 이미 낸 문항이면 아무것도 바꾸지 않는다(다시 전송된 경우 포함)
  if exists (select 1 from public.submissions where student_id = s.id and question_id = q.id) then
    return public._student_progress(s.id, s.class_id) || jsonb_build_object('already_submitted', true);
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

  -- 내용 확인 (개념 1~3개, 중복 없음, 2차시는 원리만)
  if cardinality(p_concept_ids) > 3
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

  insert into public.submissions
    (student_id, question_id, question_version_id, concept_ids, marks, stage_state, effect_text)
  values
    (s.id, q.id, p_question_version_id, p_concept_ids, p_marks, p_stage_state, effect)
  on conflict (student_id, question_id) do nothing;
  get diagnostics inserted = row_count;

  return public._student_progress(s.id, s.class_id) || jsonb_build_object('already_submitted', inserted = 0);
end;
$$;

-- -------------------------------------------------------------
-- 자기 점검 저장 (제출한 문항에만)
-- -------------------------------------------------------------
create function public.student_self_check(
  p_code        text,
  p_key         text,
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
  s := public._find_student(p_code, p_key);
  if p_concept not in ('yes', 'some', 'no') or p_marks not in ('yes', 'some', 'no')
     or p_effect not in ('yes', 'some', 'no') then
    raise exception 'invalid_self_check';
  end if;
  update public.submissions
  set self_check = jsonb_build_object('concept', p_concept, 'marks', p_marks, 'effect', p_effect)
  where student_id = s.id and question_id = p_question_id;
  if not found then
    raise exception 'not_submitted';
  end if;
end;
$$;

revoke execute on function public.student_self_check(text, text, uuid, text, text, text) from public;
grant execute on function public.student_self_check(text, text, uuid, text, text, text) to anon, authenticated;
