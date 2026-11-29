-- Applies the production media configuration after 001_full_schema.sql.
-- The client stores public URLs in complaints.image, complaints.image_url,
-- complaints.voice_audio, and complaint_attachments.file. There is no
-- complaint_media table in this schema.

insert into storage.buckets (id, name, public)
values
  ('complaint-photos', 'complaint-photos', true),
  ('voice-notes', 'voice-notes', true),
  ('completion-photos', 'completion-photos', true),
  ('avatars', 'avatars', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "authenticated storage read" on storage.objects;
drop policy if exists "authenticated storage upload" on storage.objects;
drop policy if exists "citizen uploads report media" on storage.objects;
drop policy if exists "worker uploads completion media" on storage.objects;

create policy "citizen uploads report media"
on storage.objects for insert to authenticated
with check (
  (
    bucket_id = 'voice-notes'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  or (
    bucket_id = 'complaint-photos'
    and exists (
      select 1 from public.complaints
      where id::text = (storage.foldername(name))[1]
        and submitted_by = auth.uid()
        and is_deleted = false
    )
  )
);

create policy "worker uploads completion media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'completion-photos'
  and exists (
    select 1 from public.complaints
    where id::text = (storage.foldername(name))[1]
      and assigned_worker = auth.uid()
      and is_deleted = false
  )
);
