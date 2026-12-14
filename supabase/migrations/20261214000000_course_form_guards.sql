-- T08: kursus baru wajib draft; guru tidak boleh langsung publish via insert.
drop policy courses_teacher_insert on public.courses;

create policy courses_teacher_insert on public.courses for insert to authenticated
  with check (
    teacher_id = auth.uid()
    and status = 'draft'
    and published_at is null
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'teacher'
    )
  );

-- T08: guru hanya menulis thumbnail di folder miliknya.
create policy storage_course_thumbnail_write on storage.objects for all to authenticated
  using (
    bucket_id = 'course-thumbnails'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'course-thumbnails'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
