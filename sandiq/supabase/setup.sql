-- Run once in a new, dedicated Sandiq project after creating the confirmed owner.
begin;

create table public.sandiq_archive (
  owner_id uuid primary key references auth.users(id) on delete restrict,
  revision bigint not null default 0 check (revision >= 0),
  contents jsonb,
  constraint valid_archive check (contents is null or
    (contents ?& array['files','folders'] and jsonb_typeof(contents->'files')='array'
      and jsonb_typeof(contents->'folders')='array'))
);
alter table public.sandiq_archive enable row level security;
revoke all on public.sandiq_archive from public, anon, authenticated;
grant select, update(contents, revision) on public.sandiq_archive to authenticated;
create policy sandiq_read on public.sandiq_archive for select to authenticated
  using (owner_id = (select auth.uid()));
create policy sandiq_write on public.sandiq_archive for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Replace the placeholder only in the SQL editor. Never commit a real ID.
insert into public.sandiq_archive(owner_id)
values ('REPLACE_WITH_OWNER_UID'::uuid);

insert into storage.buckets (id, name, public, file_size_limit)
values ('sandiq', 'sandiq', false, 52428800);

create policy sandiq_files_read on storage.objects for select to authenticated
  using (bucket_id='sandiq' and split_part(name,'/',1)=(select auth.uid())::text
    and exists (select 1 from public.sandiq_archive where owner_id=(select auth.uid())));
create policy sandiq_files_upload on storage.objects for insert to authenticated
  with check (bucket_id='sandiq' and split_part(name,'/',1)=(select auth.uid())::text
    and exists (select 1 from public.sandiq_archive where owner_id=(select auth.uid())));
create policy sandiq_files_remove on storage.objects for delete to authenticated
  using (bucket_id='sandiq' and split_part(name,'/',1)=(select auth.uid())::text
    and exists (select 1 from public.sandiq_archive where owner_id=(select auth.uid())));
commit;
