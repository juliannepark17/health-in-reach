-- Health In Reach: tables
-- Safe to run more than once.

-- People allowed into the private dashboard, matched to their Google sign-in email.
-- role 'admin'  = everything, including deleting, categories and the team list
-- role 'editor' = create, edit, publish and archive resources; moderate feedback
create table if not exists public.admin_users (
  email text primary key check (email = lower(email)),
  role text not null default 'editor' check (role in ('admin', 'editor')),
  added_at timestamptz not null default now()
);

-- Categories -----------------------------------------------------------------
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  labels jsonb not null default '{}'::jsonb,  -- the name in other languages, by language code
  color text not null default '#17594A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort int not null default 0
);
create table if not exists public.audiences (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  labels jsonb not null default '{}'::jsonb,  -- the name in other languages, by language code
  sort int not null default 0
);
create table if not exists public.regions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  labels jsonb not null default '{}'::jsonb,  -- the name in other languages, by language code
  sort int not null default 0
);
-- "formats" are resource types: safety card, recipe, checklist and so on
create table if not exists public.formats (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  labels jsonb not null default '{}'::jsonb,  -- the name in other languages, by language code
  sort int not null default 0
);
create table if not exists public.languages (
  code text primary key check (code ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$'),
  name text not null check (char_length(name) between 1 and 120),
  sort int not null default 0
);
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 80)
);

-- Resources --------------------------------------------------------------------
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null check (kind in ('article', 'pdf', 'video', 'image', 'link', 'guide')),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  format_id uuid references public.formats (id) on delete set null,
  default_language text not null references public.languages (code) on update cascade,
  file_path text,
  file_name text,
  file_type text,
  file_size bigint,
  external_url text check (external_url is null or external_url ~* '^https?://'),
  time_needed text not null default '' check (char_length(time_needed) <= 80),
  -- a resource is standalone when guide_id is null, otherwise it is a part of that guide
  guide_id uuid references public.resources (id) on delete set null,
  guide_position int not null default 0,
  version int not null default 1,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);
create index if not exists resources_status_idx on public.resources (status);
create index if not exists resources_guide_idx on public.resources (guide_id);

-- One row per language a resource is written in
create table if not exists public.resource_translations (
  resource_id uuid not null references public.resources (id) on delete cascade,
  language_code text not null references public.languages (code) on update cascade on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  summary text not null default '' check (char_length(summary) <= 600),
  body text not null default '' check (char_length(body) <= 200000),
  primary key (resource_id, language_code)
);

create table if not exists public.resource_topics (
  resource_id uuid not null references public.resources (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  primary key (resource_id, topic_id)
);
create table if not exists public.resource_audiences (
  resource_id uuid not null references public.resources (id) on delete cascade,
  audience_id uuid not null references public.audiences (id) on delete cascade,
  primary key (resource_id, audience_id)
);
create table if not exists public.resource_regions (
  resource_id uuid not null references public.resources (id) on delete cascade,
  region_id uuid not null references public.regions (id) on delete cascade,
  primary key (resource_id, region_id)
);
create table if not exists public.resource_tags (
  resource_id uuid not null references public.resources (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (resource_id, tag_id)
);

-- Every save adds a row here: the full resource as it was at that version
create table if not exists public.resource_revisions (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources (id) on delete cascade,
  version int not null,
  status text not null,
  change_note text not null default '' check (char_length(change_note) <= 600),
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  created_by text,
  unique (resource_id, version)
);

-- Community feedback on a resource, and requests for new resources
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('resource', 'request')),
  resource_id uuid references public.resources (id) on delete set null,
  resource_title text not null default '',
  verdict text check (verdict is null or verdict in ('worked', 'partly', 'didnt')),
  message text not null default '' check (char_length(message) <= 4000),
  answering_as text not null default '' check (char_length(answering_as) <= 200),
  place text not null default '' check (char_length(place) <= 200),
  contact text not null default '' check (char_length(contact) <= 300),
  language text not null default '' check (char_length(language) <= 20),
  status text not null default 'new' check (status in ('new', 'addressed', 'spam')),
  created_at timestamptz not null default now()
);
create index if not exists feedback_resource_idx on public.feedback (resource_id);

-- Used only to limit how often one connection can submit feedback (no raw IP addresses are kept)
create table if not exists public.feedback_throttle (
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists feedback_throttle_idx on public.feedback_throttle (created_at);

create table if not exists public.site_settings (
  id int primary key check (id = 1),
  name text not null default 'Health In Reach',
  tagline jsonb not null default '{}'::jsonb   -- one entry per language code
);
-- Health In Reach: roles, row level security, and the functions the site calls
-- Safe to run more than once.

-- Who is signed in? ------------------------------------------------------------
create or replace function public.my_role()
returns text language sql stable security definer set search_path = '' as $$
  select a.role from public.admin_users a
  where a.email = lower(coalesce(auth.jwt() ->> 'email', ''));
$$;
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null;
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role() = 'admin', false);
$$;

-- Row level security: everything is locked, then opened rule by rule ------------
do $$
declare t text;
begin
  foreach t in array array['admin_users','topics','audiences','regions','formats','languages','tags',
    'resources','resource_translations','resource_topics','resource_audiences','resource_regions','resource_tags',
    'resource_revisions','feedback','feedback_throttle','site_settings']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- categories and site settings: everyone reads, admins change
  foreach t in array array['topics','audiences','regions','formats','languages','site_settings']
  loop
    execute format('drop policy if exists "public read" on public.%I', t);
    execute format('create policy "public read" on public.%I for select to anon, authenticated using (true)', t);
    execute format('drop policy if exists "admins write" on public.%I', t);
    execute format('create policy "admins write" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;

  -- links between a resource and its categories: visible when the resource is
  foreach t in array array['resource_translations','resource_topics','resource_audiences','resource_regions','resource_tags']
  loop
    execute format('drop policy if exists "read with resource" on public.%I', t);
    execute format('create policy "read with resource" on public.%I for select to anon, authenticated using (
      public.is_staff() or exists (select 1 from public.resources r where r.id = resource_id and r.status = ''published''))', t);
    execute format('drop policy if exists "staff write" on public.%I', t);
    execute format('create policy "staff write" on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;

-- tags: everyone reads, any staff member can add or rename, admins delete
drop policy if exists "public read" on public.tags;
create policy "public read" on public.tags for select to anon, authenticated using (true);
drop policy if exists "staff add" on public.tags;
create policy "staff add" on public.tags for insert to authenticated with check (public.is_staff());
drop policy if exists "staff rename" on public.tags;
create policy "staff rename" on public.tags for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "admins delete" on public.tags;
create policy "admins delete" on public.tags for delete to authenticated using (public.is_admin());

-- resources: visitors see published only; staff see all; only admins delete
drop policy if exists "read published or staff" on public.resources;
create policy "read published or staff" on public.resources for select to anon, authenticated
  using (status = 'published' or public.is_staff());
drop policy if exists "staff insert" on public.resources;
create policy "staff insert" on public.resources for insert to authenticated with check (public.is_staff());
drop policy if exists "staff update" on public.resources;
create policy "staff update" on public.resources for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "admins delete" on public.resources;
create policy "admins delete" on public.resources for delete to authenticated using (public.is_admin());

-- version history: staff read; rows are written only by save_resource() below
drop policy if exists "staff read" on public.resource_revisions;
create policy "staff read" on public.resource_revisions for select to authenticated using (public.is_staff());

-- feedback: written only by submit_feedback() below; staff read and moderate
drop policy if exists "staff read" on public.feedback;
create policy "staff read" on public.feedback for select to authenticated using (public.is_staff());
drop policy if exists "staff moderate" on public.feedback;
create policy "staff moderate" on public.feedback for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "staff delete" on public.feedback;
create policy "staff delete" on public.feedback for delete to authenticated using (public.is_staff());

-- team list: staff can see it, admins change it
drop policy if exists "staff read" on public.admin_users;
create policy "staff read" on public.admin_users for select to authenticated using (public.is_staff());
drop policy if exists "admins write" on public.admin_users;
create policy "admins write" on public.admin_users for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- feedback_throttle: no policies. Nobody reads or writes it directly.

-- Table permissions (the policies above still decide which rows) -----------------
grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
grant select on public.topics, public.audiences, public.regions, public.formats, public.languages, public.tags,
  public.site_settings, public.resources, public.resource_translations, public.resource_topics,
  public.resource_audiences, public.resource_regions, public.resource_tags to anon, authenticated;
grant insert, update, delete on public.topics, public.audiences, public.regions, public.formats, public.languages,
  public.tags, public.site_settings, public.admin_users to authenticated;
grant select on public.admin_users, public.resource_revisions, public.feedback to authenticated;
grant update, delete on public.feedback to authenticated;
grant delete on public.resources to authenticated;

-- Save a resource: one call writes the resource, its translations, its categories
-- and a new entry in its version history, all together or not at all.
create or replace function public.save_resource(p jsonb, change_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  rid uuid := nullif(p ->> 'id', '')::uuid;
  st text := coalesce(p ->> 'status', 'draft');
  k text := p ->> 'kind';
  deflang text := p ->> 'default_language';
  gid uuid := nullif(p ->> 'guide_id', '')::uuid;
  who text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v int;
  base text;
  s text;
  n int := 1;
begin
  if not public.is_staff() then raise exception 'Only the toolkit team can save resources.'; end if;
  if st not in ('draft', 'published', 'archived') then raise exception 'Unknown status.'; end if;
  if not exists (select 1 from public.languages l where l.code = deflang) then raise exception 'Choose a main language.'; end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(p -> 'translations', '[]'::jsonb)) x
    where x ->> 'language_code' = deflang and btrim(coalesce(x ->> 'title', '')) <> ''
  ) then raise exception 'Add a title in the main language.'; end if;
  if k = 'guide' or gid = rid or not exists (select 1 from public.resources g where g.id = gid and g.kind = 'guide') then
    gid := null;  -- guides cannot sit inside guides, and the parent must be a guide
  end if;

  if rid is null then
    select btrim(regexp_replace(lower(x ->> 'title'), '[^a-z0-9]+', '-', 'g'), '-') into base
      from jsonb_array_elements(p -> 'translations') x where x ->> 'language_code' = deflang limit 1;
    base := coalesce(nullif(left(base, 60), ''), 'resource');
    s := base;
    while exists (select 1 from public.resources r where r.slug = s) loop n := n + 1; s := base || '-' || n; end loop;
    v := 1;
    insert into public.resources (slug, kind, status, format_id, default_language, file_path, file_name, file_type, file_size,
      external_url, time_needed, guide_id, guide_position, version, published_at, updated_by)
    values (s, k, st, (select f.id from public.formats f where f.id = nullif(p ->> 'format_id', '')::uuid), deflang,
      nullif(p ->> 'file_path', ''), nullif(p ->> 'file_name', ''), nullif(p ->> 'file_type', ''), nullif(p ->> 'file_size', '')::bigint,
      nullif(btrim(p ->> 'external_url'), ''), coalesce(p ->> 'time_needed', ''), gid, coalesce((p ->> 'guide_position')::int, 0),
      v, case when st = 'published' then now() end, who)
    returning id into rid;
  else
    select r.version + 1 into v from public.resources r where r.id = rid for update;
    if not found then raise exception 'That resource no longer exists.'; end if;
    update public.resources r set
      kind = k, status = st,
      format_id = (select f.id from public.formats f where f.id = nullif(p ->> 'format_id', '')::uuid),
      default_language = deflang,
      file_path = nullif(p ->> 'file_path', ''), file_name = nullif(p ->> 'file_name', ''),
      file_type = nullif(p ->> 'file_type', ''), file_size = nullif(p ->> 'file_size', '')::bigint,
      external_url = nullif(btrim(p ->> 'external_url'), ''), time_needed = coalesce(p ->> 'time_needed', ''),
      guide_id = gid, guide_position = coalesce((p ->> 'guide_position')::int, 0),
      version = v, updated_at = now(), updated_by = who,
      published_at = case when st = 'published' and r.published_at is null then now() else r.published_at end
    where r.id = rid;
  end if;

  delete from public.resource_translations t where t.resource_id = rid;
  insert into public.resource_translations (resource_id, language_code, title, summary, body)
  select rid, l.code, btrim(x ->> 'title'), coalesce(x ->> 'summary', ''), coalesce(x ->> 'body', '')
  from jsonb_array_elements(p -> 'translations') x
  join public.languages l on l.code = x ->> 'language_code'
  where btrim(coalesce(x ->> 'title', '')) <> '';

  delete from public.resource_topics t where t.resource_id = rid;
  insert into public.resource_topics select rid, c.id from public.topics c
    where c.id::text in (select jsonb_array_elements_text(coalesce(p -> 'topics', '[]'::jsonb)));
  delete from public.resource_audiences t where t.resource_id = rid;
  insert into public.resource_audiences select rid, c.id from public.audiences c
    where c.id::text in (select jsonb_array_elements_text(coalesce(p -> 'audiences', '[]'::jsonb)));
  delete from public.resource_regions t where t.resource_id = rid;
  insert into public.resource_regions select rid, c.id from public.regions c
    where c.id::text in (select jsonb_array_elements_text(coalesce(p -> 'regions', '[]'::jsonb)));
  delete from public.resource_tags t where t.resource_id = rid;
  insert into public.resource_tags select rid, c.id from public.tags c
    where c.id::text in (select jsonb_array_elements_text(coalesce(p -> 'tags', '[]'::jsonb)));

  insert into public.resource_revisions (resource_id, version, status, change_note, snapshot, created_by)
  values (rid, v, st, left(btrim(coalesce(change_note, '')), 600),
    p || jsonb_build_object('id', rid, 'status', st, 'guide_id', gid), who);
  return rid;
end $$;

-- Publish, unpublish or archive without opening the editor (also recorded in the history)
create or replace function public.set_resource_status(rid uuid, new_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare snap jsonb; v int;
begin
  if not public.is_staff() then raise exception 'Only the toolkit team can change resources.'; end if;
  if new_status not in ('draft', 'published', 'archived') then raise exception 'Unknown status.'; end if;
  update public.resources r set status = new_status, version = r.version + 1, updated_at = now(),
    updated_by = lower(coalesce(auth.jwt() ->> 'email', '')),
    published_at = case when new_status = 'published' and r.published_at is null then now() else r.published_at end
  where r.id = rid returning r.version into v;
  if not found then raise exception 'That resource no longer exists.'; end if;
  select h.snapshot into snap from public.resource_revisions h where h.resource_id = rid order by h.version desc limit 1;
  insert into public.resource_revisions (resource_id, version, status, change_note, snapshot, created_by)
  values (rid, v, new_status, '', coalesce(snap, '{}'::jsonb) || jsonb_build_object('status', new_status),
    lower(coalesce(auth.jwt() ->> 'email', '')));
end $$;

-- Everything the public pages need to list resources, in one small request.
-- Runs with the caller's own permissions, so visitors only ever receive published resources.
create or replace function public.get_catalog()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'site', (select to_jsonb(s) from public.site_settings s where s.id = 1),
    'topics', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort, t.name) from public.topics t), '[]'::jsonb),
    'audiences', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort, t.name) from public.audiences t), '[]'::jsonb),
    'regions', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort, t.name) from public.regions t), '[]'::jsonb),
    'formats', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort, t.name) from public.formats t), '[]'::jsonb),
    'languages', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort, t.name) from public.languages t), '[]'::jsonb),
    'tags', coalesce((select jsonb_agg(to_jsonb(t) order by t.name) from public.tags t), '[]'::jsonb),
    'resources', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'slug', r.slug, 'kind', r.kind, 'status', r.status, 'format_id', r.format_id,
        'default_language', r.default_language, 'time_needed', r.time_needed,
        'guide_id', r.guide_id, 'guide_position', r.guide_position, 'updated_at', r.updated_at, 'version', r.version,
        'tr', coalesce((select jsonb_object_agg(x.language_code, jsonb_build_object('title', x.title, 'summary', x.summary))
                 from public.resource_translations x where x.resource_id = r.id), '{}'::jsonb),
        'topics', coalesce((select jsonb_agg(x.topic_id) from public.resource_topics x where x.resource_id = r.id), '[]'::jsonb),
        'audiences', coalesce((select jsonb_agg(x.audience_id) from public.resource_audiences x where x.resource_id = r.id), '[]'::jsonb),
        'regions', coalesce((select jsonb_agg(x.region_id) from public.resource_regions x where x.resource_id = r.id), '[]'::jsonb),
        'tags', coalesce((select jsonb_agg(x.tag_id) from public.resource_tags x where x.resource_id = r.id), '[]'::jsonb)
      ) order by r.updated_at desc) from public.resources r), '[]'::jsonb)
  );
$$;

-- One resource in full, with its public "what changed and why" log
create or replace function public.get_resource(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) || jsonb_build_object(
    'translations', coalesce((select jsonb_object_agg(x.language_code,
        jsonb_build_object('title', x.title, 'summary', x.summary, 'body', x.body))
      from public.resource_translations x where x.resource_id = r.id), '{}'::jsonb),
    'changelog', coalesce((select jsonb_agg(jsonb_build_object('date', h.created_at, 'note', h.change_note) order by h.version desc)
      from public.resource_revisions h where h.resource_id = r.id and h.change_note <> '' and h.status = 'published'), '[]'::jsonb)
  )
  from public.resources r
  where r.slug = p_slug and (r.status = 'published' or public.is_staff());
$$;

-- Feedback and requests come in through this function only. Spam protection:
--   1. a hidden "website" field that people never see but bots fill in
--   2. forms sent faster than a person could fill them in are dropped
--   3. messages stuffed with links are dropped
--   4. at most 5 submissions an hour per connection, 120 an hour for the whole site
create or replace function public.submit_feedback(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  hdr json := nullif(current_setting('request.headers', true), '')::json;
  ip text := coalesce(nullif(btrim(split_part(hdr ->> 'x-forwarded-for', ',', 1)), ''), 'unknown');
  h text := md5(ip || ':health-in-reach');
  k text := p ->> 'kind';
  msg text := btrim(coalesce(p ->> 'message', ''));
  rid uuid;
  rtitle text := '';
begin
  if coalesce(p ->> 'website', '') <> '' then return 'ok'; end if;
  if coalesce(p ->> 'elapsed_ms', '') !~ '^[0-9]{1,9}$' or (p ->> 'elapsed_ms')::int < 3000 then return 'ok'; end if;
  if (select count(*) from regexp_matches(msg, 'https?://', 'gi')) > 2 then return 'ok'; end if;
  if k not in ('resource', 'request') then raise exception 'Unknown kind.'; end if;
  if char_length(msg) > 4000 then raise exception 'That message is too long.'; end if;
  if k = 'request' and msg = '' then raise exception 'Describe what you need.'; end if;
  if k = 'resource' then
    if coalesce(p ->> 'verdict', '') not in ('worked', 'partly', 'didnt') then raise exception 'Choose how it went.'; end if;
    select r.id, coalesce((select t.title from public.resource_translations t
        where t.resource_id = r.id and t.language_code = r.default_language), r.slug)
      into rid, rtitle from public.resources r
      where r.id = nullif(p ->> 'resource_id', '')::uuid and r.status = 'published';
    if rid is null then raise exception 'That resource is not available.'; end if;
  end if;

  delete from public.feedback_throttle t where t.created_at < now() - interval '1 day';
  if (select count(*) from public.feedback_throttle t where t.ip_hash = h and t.created_at > now() - interval '1 hour') >= 5
    or (select count(*) from public.feedback_throttle t where t.created_at > now() - interval '1 hour') >= 120 then
    return 'slow_down';
  end if;
  insert into public.feedback_throttle (ip_hash) values (h);

  insert into public.feedback (kind, resource_id, resource_title, verdict, message, answering_as, place, contact, language)
  values (k, rid, rtitle, case when k = 'resource' then p ->> 'verdict' end, msg,
    left(coalesce(p ->> 'answering_as', ''), 200), left(coalesce(p ->> 'place', ''), 200),
    left(coalesce(p ->> 'contact', ''), 300), left(coalesce(p ->> 'language', ''), 20));
  return 'ok';
end $$;

revoke all on function public.my_role(), public.is_staff(), public.is_admin(), public.get_catalog(),
  public.get_resource(text), public.submit_feedback(jsonb),
  public.save_resource(jsonb, text), public.set_resource_status(uuid, text) from public;
grant execute on function public.my_role(), public.is_staff(), public.is_admin(), public.get_catalog(),
  public.get_resource(text), public.submit_feedback(jsonb) to anon, authenticated;
grant execute on function public.save_resource(jsonb, text), public.set_resource_status(uuid, text) to authenticated;
-- Health In Reach: file storage for PDFs, images and short videos
-- Safe to run more than once.
-- The size limit and the list of allowed file types are enforced by Supabase itself,
-- so a file that breaks them is refused even if someone bypasses the website.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resources', 'resources', true, 52428800,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Anyone can open a file by its link (the bucket is public). Only the team can add, replace or remove files.
drop policy if exists "hir staff upload" on storage.objects;
create policy "hir staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'resources' and public.is_staff());
drop policy if exists "hir staff replace" on storage.objects;
create policy "hir staff replace" on storage.objects for update to authenticated
  using (bucket_id = 'resources' and public.is_staff()) with check (bucket_id = 'resources' and public.is_staff());
drop policy if exists "hir staff remove" on storage.objects;
create policy "hir staff remove" on storage.objects for delete to authenticated
  using (bucket_id = 'resources' and public.is_staff());
-- Health In Reach: starting categories and your own admin account
-- Safe to run more than once. Everything here can be changed later in the dashboard.

insert into public.site_settings (id, name, tagline) values (1, 'Health In Reach', jsonb_build_object(
  'en', 'Free, practical tools for staying healthy through heat, smoke, floods and more. Pick what fits your community.',
  'es', 'Herramientas gratuitas y prácticas para cuidar la salud ante el calor, el humo, las inundaciones y más. Elija lo que le sirve a su comunidad.'))
on conflict (id) do nothing;

insert into public.languages (code, name, sort)
select * from (values ('en', 'English', 1), ('es', 'Español', 2)) v (c, n, s)
where not exists (select 1 from public.languages);

insert into public.audiences (name, labels, sort)
select v.n, jsonb_build_object('es', v.es), v.s from (values ('Community members', 'Miembros de la comunidad', 1),
  ('Organizations', 'Organizaciones', 2), ('Schools', 'Escuelas', 3)) v (n, es, s)
where not exists (select 1 from public.audiences);

insert into public.regions (name, labels, sort)
select v.n, jsonb_build_object('es', v.es), v.s from (values ('Farm and rural areas', 'Zonas agrícolas y rurales', 1), ('Cities', 'Ciudades', 2),
  ('Coastal areas', 'Zonas costeras', 3), ('Mountain and forest areas', 'Zonas de montaña y bosque', 4)) v (n, es, s)
where not exists (select 1 from public.regions);

insert into public.topics (name, labels, color, sort)
select v.n, jsonb_build_object('es', v.es), v.c, v.s from (values ('Extreme heat', 'Calor extremo', '#E4572E', 1),
  ('Wildfire smoke', 'Humo de incendios', '#7D6B91', 2), ('Floods and storms', 'Inundaciones y tormentas', '#2E86C1', 3),
  ('Pesticide safety', 'Seguridad con pesticidas', '#B5179E', 4), ('Food and nutrition', 'Alimentación y nutrición', '#5A9E3F', 5),
  ('Disaster response', 'Respuesta ante desastres', '#C99A06', 6), ('Community projects', 'Proyectos comunitarios', '#17807E', 7)) v (n, es, c, s)
where not exists (select 1 from public.topics);

insert into public.formats (name, labels, sort)
select v.n, jsonb_build_object('es', v.es), v.s from (values ('Safety card', 'Tarjeta de seguridad', 1), ('Recipe', 'Receta', 2), ('Video', 'Video', 3),
  ('Checklist', 'Lista de verificación', 4), ('Fact sheet', 'Hoja informativa', 5), ('Activity', 'Actividad', 6), ('Guide', 'Guía', 7)) v (n, es, s)
where not exists (select 1 from public.formats);

-- CHANGE THIS to the Google account you will sign in with (lowercase).
insert into public.admin_users (email, role) values ('juliesp2004@gmail.com', 'admin')
on conflict (email) do nothing;
-- Health In Reach: requests by place, "fix this resource" reports, and project reports
-- Safe to run more than once. Run this after the first four files.

alter table public.feedback add column if not exists topic text not null default '' check (char_length(topic) <= 200);
alter table public.feedback add column if not exists wanted_format text not null default '' check (char_length(wanted_format) <= 200);
alter table public.feedback add column if not exists issue text not null default '' check (char_length(issue) <= 40);

-- kinds of message: feedback on a resource, a request for a new one, a fix for an existing one, a project report
alter table public.feedback drop constraint if exists feedback_kind_check;
alter table public.feedback add constraint feedback_kind_check
  check (kind in ('resource', 'request', 'fix', 'project'));

create index if not exists feedback_kind_idx on public.feedback (kind, status);

-- Replaces the earlier version of this function. Same spam protection as before.
create or replace function public.submit_feedback(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  hdr json := nullif(current_setting('request.headers', true), '')::json;
  ip text := coalesce(nullif(btrim(split_part(hdr ->> 'x-forwarded-for', ',', 1)), ''), 'unknown');
  h text := md5(ip || ':health-in-reach');
  k text := p ->> 'kind';
  msg text := btrim(coalesce(p ->> 'message', ''));
  plc text := btrim(coalesce(p ->> 'place', ''));
  iss text := coalesce(p ->> 'issue', '');
  rid uuid;
  rtitle text := '';
begin
  if coalesce(p ->> 'website', '') <> '' then return 'ok'; end if;
  if coalesce(p ->> 'elapsed_ms', '') !~ '^[0-9]{1,9}$' or (p ->> 'elapsed_ms')::int < 3000 then return 'ok'; end if;
  if (select count(*) from regexp_matches(msg, 'https?://', 'gi')) > 2 then return 'ok'; end if;
  if k is null or k not in ('resource', 'request', 'fix', 'project') then raise exception 'Unknown kind.'; end if;
  if char_length(msg) > 4000 then raise exception 'That message is too long.'; end if;
  if k in ('request', 'project') and msg = '' then raise exception 'Describe what you need.'; end if;
  if k = 'request' and plc = '' then raise exception 'Tell us where you are.'; end if;
  if k = 'resource' and coalesce(p ->> 'verdict', '') not in ('worked', 'partly', 'didnt') then raise exception 'Choose how it went.'; end if;
  if k = 'fix' and iss not in ('outdated', 'incorrect', 'unclear', 'broken', 'translation', 'local', 'other') then raise exception 'Choose what is wrong.'; end if;
  if k in ('resource', 'fix') then
    if coalesce(p ->> 'resource_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'That resource is not available.'; end if;
    select r.id, coalesce((select t.title from public.resource_translations t
        where t.resource_id = r.id and t.language_code = r.default_language), r.slug)
      into rid, rtitle from public.resources r
      where r.id = (p ->> 'resource_id')::uuid and r.status = 'published';
    if rid is null then raise exception 'That resource is not available.'; end if;
  end if;

  delete from public.feedback_throttle t where t.created_at < now() - interval '1 day';
  if (select count(*) from public.feedback_throttle t where t.ip_hash = h and t.created_at > now() - interval '1 hour') >= 5
    or (select count(*) from public.feedback_throttle t where t.created_at > now() - interval '1 hour') >= 120 then
    return 'slow_down';
  end if;
  insert into public.feedback_throttle (ip_hash) values (h);

  insert into public.feedback (kind, resource_id, resource_title, verdict, message, answering_as, place, contact, language, topic, wanted_format, issue)
  values (k, rid, rtitle, case when k = 'resource' then p ->> 'verdict' end, msg,
    left(coalesce(p ->> 'answering_as', ''), 200), left(plc, 200),
    left(coalesce(p ->> 'contact', ''), 300), left(coalesce(p ->> 'language', ''), 20),
    left(coalesce(p ->> 'topic', ''), 200), left(coalesce(p ->> 'wanted_format', ''), 200),
    case when k = 'fix' then iss else '' end);
  return 'ok';
end $$;

revoke all on function public.submit_feedback(jsonb) from public;
grant execute on function public.submit_feedback(jsonb) to anon, authenticated;
