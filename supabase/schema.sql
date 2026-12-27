-- GameZ: ملف قاعدة البيانات لمشروع Supabase جديد
-- شغّله مرة واحدة: Supabase > SQL Editor > New query > الصق الملف كاملاً > Run
begin;
create extension if not exists pgcrypto with schema extensions;

-- ========== الجداول ==========
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  first_name text not null check (length(trim(first_name)) between 1 and 40),
  last_name text not null check (length(trim(last_name)) between 1 and 40),
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  country text not null check (country ~ '^[A-Z]{2}$'),
  phone text check (length(phone) <= 20),
  bio text not null default '' check (length(bio) <= 280),
  status text not null default 'Online' check (status in ('Online','Away','Offline')),
  privacy text not null default 'Public' check (privacy in ('Public','Friends only','Private')),
  avatar_path text check (avatar_path like id::text || '/%'),
  cover_path text check (cover_path like id::text || '/%'),
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  description text not null check (length(trim(description)) between 1 and 180),
  genre text not null check (genre in ('Hangout','Gaming','Social')),
  image_path text not null,
  is_private boolean not null,
  is_listed boolean not null default true,
  password_hash text,
  created_at timestamptz not null default now()
);
create table public.room_members (
  room_id uuid references public.rooms on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  is_admin boolean not null default false,
  was_admin boolean not null default false,
  admin_muted boolean not null default false,
  primary key (room_id, user_id)
);
create unique index one_admin on public.room_members (room_id) where is_admin;
-- الحظر والكتم يبقيان حتى لو غادر العضو
create table public.room_bans (room_id uuid references public.rooms on delete cascade, user_id uuid, primary key (room_id, user_id));
create table public.room_mutes (room_id uuid references public.rooms on delete cascade, user_id uuid, primary key (room_id, user_id));
create table public.join_attempts (user_id uuid, at timestamptz default now());
create table public.room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create table public.friendships (
  requester uuid references public.profiles on delete cascade,
  addressee uuid references public.profiles on delete cascade,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index one_friendship on public.friendships (least(requester, addressee), greatest(requester, addressee));
create table public.direct_messages (
  id bigint generated always as identity primary key,
  sender uuid not null references public.profiles on delete cascade,
  recipient uuid not null references public.profiles on delete cascade,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create table public.activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  title text not null,
  room_id uuid,
  created_at timestamptz not null default now()
);

-- ========== الحماية: لا وصول مباشر إلا لملفك الشخصي ==========
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_bans enable row level security;
alter table public.room_mutes enable row level security;
alter table public.join_attempts enable row level security;
alter table public.room_messages enable row level security;
alter table public.friendships enable row level security;
alter table public.direct_messages enable row level security;
alter table public.activity enable row level security;
revoke all on public.profiles, public.rooms, public.room_members, public.room_bans, public.room_mutes, public.join_attempts,
  public.room_messages, public.friendships, public.direct_messages, public.activity from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, first_name, last_name, username, country, phone) on public.profiles to authenticated;
grant update (first_name, last_name, username, country, phone, bio, status, privacy, avatar_path, cover_path) on public.profiles to authenticated;
create policy own_read on public.profiles for select using (id = auth.uid());
create policy own_insert on public.profiles for insert with check (id = auth.uid());
create policy own_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- حساب Gmail مؤكَّد فقط يستطيع إكمال بياناته
create function public.require_gmail() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from auth.users where id = new.id and lower(email) like '%@gmail.com' and email_confirmed_at is not null)
  then raise exception 'gmail required'; end if;
  return new;
end $$;
create trigger require_gmail before insert on public.profiles for each row execute function public.require_gmail();
create function public.touch() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger touch before update of first_name, last_name, username, country, phone, bio, status, privacy, avatar_path, cover_path
  on public.profiles for each row execute function public.touch();
create function public.touch_presence() returns void language sql security definer set search_path = public as $$
  update profiles set last_seen = now() where id = auth.uid() $$;

create function public.is_online(p public.profiles) returns boolean language sql stable as $$
  select p.status <> 'Offline' and p.last_seen > now() - interval '90 seconds' $$;

-- ========== الغرف ==========
create function public.list_rooms() returns table (
  id uuid, name text, description text, genre text, image_path text, is_private boolean, is_listed boolean,
  members bigint, online bigint, owner_id uuid, owner_name text, owner_avatar text, is_member boolean)
language sql security definer set search_path = public as $$
  select r.id, r.name, r.description, r.genre, r.image_path, r.is_private, r.is_listed,
    count(m.user_id), count(m.user_id) filter (where is_online(p)),
    (array_agg(p.id) filter (where m.is_admin))[1],
    (array_agg(p.first_name) filter (where m.is_admin))[1],
    (array_agg(p.avatar_path) filter (where m.is_admin))[1],
    coalesce(bool_or(m.user_id = auth.uid()), false)
  from rooms r join room_members m on m.room_id = r.id join profiles p on p.id = m.user_id
  group by r.id order by r.created_at desc $$;
-- الغرف المخفية لا تظهر في القائمة، ويُوصل إليها بالرابط
create function public.visible_rooms(p_room uuid default null) returns table (
  id uuid, name text, description text, genre text, image_path text, is_private boolean, is_listed boolean,
  members bigint, online bigint, owner_id uuid, owner_name text, owner_avatar text, is_member boolean)
language sql security definer set search_path = public as $$
  select * from list_rooms() l where case when p_room is null then l.is_listed or l.is_member else l.id = p_room end $$;

create function public.create_room(p_name text, p_description text, p_genre text, p_image text, p_private boolean, p_listed boolean, p_password text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid;
begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'profile incomplete'; end if;
  if p_private and coalesce(length(p_password), 0) < 4 then raise exception 'password required'; end if;
  if p_image is null or p_image not like auth.uid()::text || '/%'
     or not exists (select 1 from storage.objects where bucket_id = 'images' and name = p_image)
  then raise exception 'room image required'; end if;
  perform 1 from profiles where id = auth.uid() for update;
  if (select count(*) from room_members where user_id = auth.uid()) >= 5 then raise exception 'too many rooms'; end if;
  insert into rooms (name, description, genre, image_path, is_private, is_listed, password_hash)
    values (trim(p_name), trim(p_description), p_genre, p_image, p_private, p_listed or p_private,
            case when p_private then crypt(p_password, gen_salt('bf')) end) returning id into rid;
  insert into room_members (room_id, user_id, is_admin, was_admin) values (rid, auth.uid(), true, true);
  insert into activity (user_id, title, room_id) values (auth.uid(), 'Created ' || trim(p_name), rid);
  return rid;
end $$;

create function public.join_room(p_room uuid, p_password text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare r rooms;
begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'profile incomplete'; end if;
  select * into r from rooms where id = p_room for update;
  if not found then return 'gone'; end if;
  if exists (select 1 from room_bans where room_id = p_room and user_id = auth.uid()) then return 'banned'; end if;
  if exists (select 1 from room_members where room_id = p_room and user_id = auth.uid()) then return 'ok'; end if;
  if r.is_private then
    if (select count(*) from join_attempts where user_id = auth.uid() and at > now() - interval '10 minutes') >= 10 then return 'rate'; end if;
    if crypt(coalesce(p_password, ''), r.password_hash) <> r.password_hash then
      insert into join_attempts (user_id) values (auth.uid()); return 'bad_password';
    end if;
  end if;
  insert into room_members (room_id, user_id, admin_muted)
    values (p_room, auth.uid(), exists (select 1 from room_mutes where room_id = p_room and user_id = auth.uid()));
  insert into activity (user_id, title, room_id) values (auth.uid(), 'Joined ' || r.name, p_room);
  return 'ok';
end $$;

-- داخلية: المغادرة ونقل الإشراف وإغلاق الغرفة الفارغة
create function public.drop_member(p_room uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m room_members;
begin
  perform 1 from rooms where id = p_room for update;
  delete from room_members where room_id = p_room and user_id = p_user returning * into m;
  if not found then return; end if;
  if m.was_admin then insert into room_bans values (p_room, p_user) on conflict do nothing; end if;
  if not exists (select 1 from room_members where room_id = p_room) then delete from rooms where id = p_room;
  elsif m.is_admin then
    update room_members set is_admin = true, was_admin = true, admin_muted = false
    where room_id = p_room and user_id = (select user_id from room_members where room_id = p_room order by joined_at limit 1);
    delete from room_mutes where room_id = p_room and user_id in (select user_id from room_members where room_id = p_room and is_admin);
  end if;
end $$;
create function public.leave_room(p_room uuid) returns void language sql security definer set search_path = public as $$ select drop_member(p_room, auth.uid()) $$;

-- حذف الحساب: ينتقل الإشراف أولاً حتى لا تبقى غرفة بلا أدمن
create function public.before_profile_delete() returns trigger language plpgsql security definer set search_path = public as $$
begin perform drop_member(room_id, old.id) from room_members where user_id = old.id; return old; end $$;
create trigger before_profile_delete before delete on public.profiles for each row execute function public.before_profile_delete();

create function public.assert_admin(p_room uuid, p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from rooms where id = p_room for update;
  if p_target = auth.uid()
    or not exists (select 1 from room_members where room_id = p_room and user_id = auth.uid() and is_admin)
    or not exists (select 1 from room_members where room_id = p_room and user_id = p_target)
  then raise exception 'not allowed'; end if;
end $$;
create function public.kick_member(p_room uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_admin(p_room, p_user);
  insert into room_bans values (p_room, p_user) on conflict do nothing;
  perform drop_member(p_room, p_user);
end $$;
create function public.set_admin_mute(p_room uuid, p_user uuid, p_muted boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_admin(p_room, p_user);
  update room_members set admin_muted = p_muted where room_id = p_room and user_id = p_user;
  if p_muted then insert into room_mutes values (p_room, p_user) on conflict do nothing;
  else delete from room_mutes where room_id = p_room and user_id = p_user; end if;
end $$;
create function public.transfer_admin(p_room uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_admin(p_room, p_user);
  update room_members set is_admin = false where room_id = p_room and user_id = auth.uid();
  update room_members set is_admin = true, was_admin = true, admin_muted = false where room_id = p_room and user_id = p_user;
  delete from room_mutes where room_id = p_room and user_id = p_user;
end $$;
create function public.room_members_list(p_room uuid)
returns table (user_id uuid, first_name text, username text, avatar_path text, is_admin boolean, admin_muted boolean, online boolean)
language sql security definer set search_path = public as $$
  select p.id, p.first_name, p.username, p.avatar_path, m.is_admin, m.admin_muted, is_online(p)
  from room_members m join profiles p on p.id = m.user_id
  where m.room_id = p_room and exists (select 1 from room_members x where x.room_id = p_room and x.user_id = auth.uid())
  order by m.joined_at $$;

-- ========== دردشة الغرفة ==========
create function public.send_room_message(p_room uuid, p_body text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from room_members where room_id = p_room and user_id = auth.uid()) then raise exception 'not a member'; end if;
  insert into room_messages (room_id, user_id, body) values (p_room, auth.uid(), trim(p_body));
end $$;
create function public.room_messages_list(p_room uuid)
returns table (id bigint, user_id uuid, first_name text, avatar_path text, body text, created_at timestamptz)
language sql security definer set search_path = public as $$
  select * from (
    select t.id, t.user_id, p.first_name, p.avatar_path, t.body, t.created_at
    from room_messages t join profiles p on p.id = t.user_id
    where t.room_id = p_room and exists (select 1 from room_members x where x.room_id = p_room and x.user_id = auth.uid())
    order by t.id desc limit 100) last order by id $$;

-- ========== الأصدقاء والرسائل ==========
create function public.are_friends(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where accepted and ((requester = a and addressee = b) or (requester = b and addressee = a))) $$;
create function public.add_friend(p_username text) returns text language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'profile incomplete'; end if;
  select id into other from profiles where username = lower(trim(p_username));
  if other is null then return 'not_found'; end if;
  if other = auth.uid() then return 'self'; end if;
  if are_friends(auth.uid(), other) then return 'friends'; end if;
  update friendships set accepted = true where requester = other and addressee = auth.uid();
  if found then return 'accepted'; end if;
  insert into friendships (requester, addressee) values (auth.uid(), other) on conflict do nothing;
  return 'sent';
end $$;
create function public.remove_friend(p_user uuid) returns void language sql security definer set search_path = public as $$
  delete from friendships where (requester = auth.uid() and addressee = p_user) or (addressee = auth.uid() and requester = p_user) $$;
create function public.list_friends()
returns table (user_id uuid, first_name text, username text, avatar_path text, state text, online boolean, unread bigint, since timestamptz)
language sql security definer set search_path = public as $$
  select p.id, p.first_name, p.username, p.avatar_path,
    case when f.accepted then 'friend' when f.requester = auth.uid() then 'sent' else 'received' end,
    f.accepted and is_online(p),
    (select count(*) from direct_messages d where d.sender = p.id and d.recipient = auth.uid() and d.read_at is null),
    f.created_at
  from friendships f join profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee) order by p.first_name $$;
create function public.send_dm(p_user uuid, p_body text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not are_friends(auth.uid(), p_user) then raise exception 'not friends'; end if;
  insert into direct_messages (sender, recipient, body) values (auth.uid(), p_user, trim(p_body));
end $$;
create function public.dm_list(p_user uuid) returns table (id bigint, mine boolean, body text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  update direct_messages d set read_at = now() where d.sender = p_user and d.recipient = auth.uid() and d.read_at is null;
  return query select * from (
    select d.id, d.sender = auth.uid(), d.body, d.created_at from direct_messages d
    where (d.sender = auth.uid() and d.recipient = p_user) or (d.sender = p_user and d.recipient = auth.uid())
    order by d.id desc limit 100) last order by 1;
end $$;
create function public.my_activity() returns table (title text, room_id uuid, created_at timestamptz)
language sql security definer set search_path = public as $$
  select a.title, a.room_id, a.created_at from activity a where a.user_id = auth.uid() order by a.id desc limit 50 $$;

-- ========== صلاحيات الدوال ==========
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.visible_rooms(uuid) to anon, authenticated;
grant execute on function public.is_online(public.profiles) to authenticated;
grant execute on function
  public.touch_presence(),
  public.create_room(text,text,text,text,boolean,boolean,text), public.join_room(uuid,text), public.leave_room(uuid),
  public.kick_member(uuid,uuid), public.set_admin_mute(uuid,uuid,boolean), public.transfer_admin(uuid,uuid), public.room_members_list(uuid),
  public.send_room_message(uuid,text), public.room_messages_list(uuid),
  public.add_friend(text), public.remove_friend(uuid), public.list_friends(), public.send_dm(uuid,text), public.dm_list(uuid), public.my_activity()
  to authenticated;

-- ========== تخزين الصور ==========
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 8388608, array['image/png','image/jpeg','image/webp','image/gif']);
create policy gz_upload on storage.objects for insert to authenticated with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy gz_select on storage.objects for select to authenticated using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy gz_delete on storage.objects for delete to authenticated using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
commit;
