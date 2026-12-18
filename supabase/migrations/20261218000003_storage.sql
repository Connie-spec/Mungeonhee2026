-- 1차시 사진 저장소 (Supabase Storage 전용: 이 PC의 자동 점검에서는 실행하지 않는다)
-- 경로 규칙: question-images/<교사 id>/<파일 이름>
-- 학생은 로그인 없이 사진을 봐야 하므로 읽기는 공개, 올리기·지우기는 본인 폴더만.
-- 복제한 수업은 같은 사진 파일을 함께 쓰므로, 사진 파일은 수업을 지워도 남겨 둔다.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-images', 'question-images', true, 10485760,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy question_images_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'question-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy question_images_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'question-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy question_images_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-images' and (storage.foldername(name))[1] = auth.uid()::text);
