-- ═══════════════════════════════════════════════════════════════════════════
-- Oddly ID: the tables behind oddly-account.js.
-- Run this once in Supabase: SQL Editor → New query → paste → Run.
-- It is safe to run again; it only creates what is missing and refreshes the rules.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── profiles: the name, avatar and color someone picks for their Oddly ID ──
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text check (display_name is null or char_length(display_name) between 1 and 40),
  avatar        text not null default '🙂' check (char_length(avatar) between 1 and 16),
  color         text not null default '#7B4FFF' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ── saves: one row per person per app, holding that app's saves ──
-- data is the app's browser saves as { "save name": "saved text", ... }.
-- To add a new app, add its name to the list in saves_app_check and to APPS in oddly-account.js.
create table if not exists public.saves (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  app         text not null,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  primary key (user_id, app)
);
alter table public.saves drop constraint if exists saves_app_check;
alter table public.saves add constraint saves_app_check check (app in ('ovision', 'oos', 'oddlyos', 'war'));
alter table public.saves drop constraint if exists saves_data_check;
alter table public.saves add constraint saves_data_check check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 524288);

-- ── The server sets the time on every change, so no browser can fake one ──
create or replace function public.oddly_touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists saves_touch on public.saves;
create trigger saves_touch before insert or update on public.saves
  for each row execute function public.oddly_touch_updated_at();
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before insert or update on public.profiles
  for each row execute function public.oddly_touch_updated_at();

-- ── Every new Oddly ID gets a profile ──
create or replace function public.oddly_new_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created_oddly on auth.users;
create trigger on_auth_user_created_oddly after insert on auth.users
  for each row execute function public.oddly_new_profile();

-- ── Row-level security: each person can only see and change their own rows ──
alter table public.profiles enable row level security;
alter table public.saves enable row level security;

drop policy if exists "Own profile: read" on public.profiles;
drop policy if exists "Own profile: create" on public.profiles;
drop policy if exists "Own profile: change" on public.profiles;
create policy "Own profile: read"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "Own profile: create" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "Own profile: change" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Own saves: read" on public.saves;
drop policy if exists "Own saves: create" on public.saves;
drop policy if exists "Own saves: change" on public.saves;
drop policy if exists "Own saves: delete" on public.saves;
create policy "Own saves: read"   on public.saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own saves: create" on public.saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own saves: change" on public.saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own saves: delete" on public.saves for delete to authenticated using ((select auth.uid()) = user_id);

-- Signed-out visitors get nothing at all.
revoke all on public.profiles, public.saves from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.saves to authenticated;

-- ── "Delete my Oddly ID" on the account page ──
-- Removes the person's sign-in; their profile and saves go with it (on delete cascade).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.oddly_new_profile() from public, anon, authenticated;
revoke all on function public.oddly_touch_updated_at() from public, anon, authenticated;

-- ═══════════════════════════════════════════════════════════════════════════
-- The newsletter and Notifications, for people with an Oddly ID.
-- An issue's words live only here, never in the website's files.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── newsletter_issues: one row per issue ──
-- body is the issue's text in the format newsletter.html reads.
-- publish_at empty = a draft nobody can read. In the future = it appears by itself at that time.
create table if not exists public.newsletter_issues (
  number      integer primary key check (number > 0),
  headline    text not null check (char_length(headline) between 1 and 200),
  body        text not null check (char_length(body) between 1 and 100000),
  publish_at  timestamptz,
  created_at  timestamptz not null default now()
);

-- ── notifications: what shows up in everyone's Notifications ──
create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null default '' check (char_length(body) <= 300),
  link        text not null check (link ~ '^/[A-Za-z0-9]'),
  issue       integer unique references public.newsletter_issues (number) on delete cascade,
  publish_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_publish_at on public.notifications (publish_at desc);

-- ── notification_reads: a row means this person has read that notification ──
create table if not exists public.notification_reads (
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  notification_id  bigint not null references public.notifications (id) on delete cascade,
  read_at          timestamptz not null default now(),
  primary key (user_id, notification_id)
);
create index if not exists notification_reads_notification on public.notification_reads (notification_id);

-- ── Every issue makes one notification, and keeps it in step ──
create or replace function public.oddly_issue_notification()
returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.notifications (title, body, link, issue, publish_at)
  values ('This Can Be Improved, issue ' || new.number, new.headline, '/newsletter.html#issue-' || new.number, new.number, new.publish_at)
  on conflict (issue) do update set body = excluded.body, publish_at = excluded.publish_at;
  return new;
end $$;
revoke all on function public.oddly_issue_notification() from public, anon, authenticated;

drop trigger if exists newsletter_issue_notification on public.newsletter_issues;
create trigger newsletter_issue_notification after insert or update on public.newsletter_issues
  for each row execute function public.oddly_issue_notification();

-- ── Row-level security: signed-in people read what is out, and keep their own read marks ──
alter table public.newsletter_issues enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;

drop policy if exists "Issues: signed in, once out" on public.newsletter_issues;
create policy "Issues: signed in, once out" on public.newsletter_issues for select to authenticated
  using (publish_at <= now() and (select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);

drop policy if exists "Notifications: signed in, once out" on public.notifications;
create policy "Notifications: signed in, once out" on public.notifications for select to authenticated
  using (publish_at <= now() and (select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);

drop policy if exists "Own read marks: see" on public.notification_reads;
drop policy if exists "Own read marks: add" on public.notification_reads;
create policy "Own read marks: see" on public.notification_reads for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own read marks: add" on public.notification_reads for insert to authenticated with check ((select auth.uid()) = user_id);

-- Signed-out visitors get nothing at all, and nobody can write an issue or a notification from the website.
revoke all on public.newsletter_issues, public.notifications, public.notification_reads from anon, authenticated;
grant select on public.newsletter_issues, public.notifications to authenticated;
grant select, insert on public.notification_reads to authenticated;
