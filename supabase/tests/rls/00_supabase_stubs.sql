-- ROADMAP OPS-01 : simulation minimale de ce que Supabase fournit autour du schéma `public`,
-- pour charger `supabase/schema.sql` dans un Postgres 17 jetable (scripts/test-rls.sh).
-- Seul ce que le schéma utilise est simulé : rôles, `auth.uid()` / `auth.jwt()` / `auth.role()`
-- (lus dans `request.jwt.claims`, comme PostgREST), `auth.users` et `storage`.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema extensions;
create schema vault;
create schema auth;
create schema storage;

grant usage on schema auth, extensions, storage to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key,
  email text
);

create function auth.jwt() returns jsonb
language sql stable
as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;

create function auth.uid() returns uuid
language sql stable
as $$ select nullif(auth.jwt()->>'sub', '')::uuid $$;

create function auth.role() returns text
language sql stable
as $$ select coalesce(auth.jwt()->>'role', current_user::text) $$;

create function auth.email() returns text
language sql stable
as $$ select auth.jwt()->>'email' $$;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text
);
alter table storage.objects enable row level security;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;

