-- 6단계 변경(2026-12-18 선생님 결정)
--  1) 학생은 미리 등록하지 않아도 수업 코드 + 학번으로 들어오면 자동으로 등록된다
--  2) 공개 조건에서 "학생 등록"을 뺀다
--  3) 문항 사진을 데이터베이스에 저장한다(별도 사진 저장소 없이 배포하기 위해)

-- -------------------------------------------------------------
-- 1. 학생 입장 + 자동 등록
-- -------------------------------------------------------------
create function public.student_join(p_code text, p_key text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  c public.classes;
  k text := btrim(coalesce(p_key, ''));
begin
  if length(k) = 0 then
    raise exception 'missing_key';
  end if;
  if length(k) > 40 then
    raise exception 'key_too_long';
  end if;
  select * into c from public.classes
  where code = upper(btrim(coalesce(p_code, ''))) and status = 'published';
  if not found then
    raise exception 'invalid_code';
  end if;
  insert into public.students (class_id, student_key) values (c.id, k)
  on conflict (class_id, student_key) do nothing;
  return public.student_enter(p_code, k);
end;
$$;

revoke execute on function public.student_join(text, text) from public;
grant execute on function public.student_join(text, text) to anon, authenticated;

-- -------------------------------------------------------------
-- 2. 공개 조건: 학생 등록은 더 이상 필요하지 않다
-- -------------------------------------------------------------
create or replace function public.class_publish_issues(p_class_id uuid)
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
  )
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'lesson', lesson, 'no', no)
                            order by ord, lesson, no), '[]'::jsonb)
  from issues;
$$;

-- -------------------------------------------------------------
-- 3. 문항 사진
--    경로 모양: <교사 id>/<사진 id>.<확장자>  (save_question의 경로 검사와 같다)
--    학생도 봐야 하므로 누구나 읽을 수 있고, 올리기는 교사 본인 폴더에만 된다.
-- -------------------------------------------------------------
create table public.question_images (
  path         text primary key
               check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  owner_id     uuid not null default auth.uid(),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  data         bytea not null check (octet_length(data) between 1 and 4194304),
  created_at   timestamptz not null default now()
);

alter table public.question_images enable row level security;

create policy question_images_read on public.question_images
  for select to anon, authenticated using (true);

create policy question_images_insert on public.question_images
  for insert to authenticated
  with check (owner_id = auth.uid() and split_part(path, '/', 1) = auth.uid()::text);

grant select on public.question_images to anon, authenticated;
grant insert on public.question_images to authenticated;
