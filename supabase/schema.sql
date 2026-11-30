-- ============================================================
-- 《心声 Our Voice》后台：Google 登录、玩家状态、副本权限
-- 在 Supabase 后台 → SQL Editor 里整段执行一次即可（可重复执行）。
--
-- 安全设计：
--  · 所有表都开启行级安全（RLS），并收回 anon / authenticated 对表的直接读写权限；
--    前端只能调用下面这几个函数，函数里逐一检查身份、长度、取值范围。
--  · 函数都是 SECURITY DEFINER + search_path 固定为空，防止被同名对象劫持。
--  · 管理员只能在 SQL Editor 里用 promote_admin 的那行语句指定，网页上没有任何入口能把自己升成管理员。
--  · 前端只放 anon key（公开的）；service_role key 永远不要放进网页或代码仓库。
-- ============================================================

-- ---------- 表 ----------
create table if not exists public.scenarios (
  id           text primary key check (id ~ '^[a-z0-9_]{1,24}$'),
  name         text not null check (char_length(name) <= 40),
  default_open boolean not null default true,
  sort         int not null default 0
);
insert into public.scenarios (id, name, default_open, sort) values
  ('base', '普通模式', true, 0),
  ('scen', '副本 01《谁想去学校？》', true, 1)
on conflict (id) do nothing;

create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text,
  display_name text check (char_length(display_name) <= 60),
  role         text not null default 'player' check (role in ('player','admin')),
  status       text not null default 'active' check (status in ('active','banned')),
  note         text check (char_length(note) <= 300),
  created_at   timestamptz not null default now(),
  last_seen    timestamptz,
  activity     text check (char_length(activity) <= 40)
);

create table if not exists public.scenario_access (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  scenario_id text not null references public.scenarios(id) on delete cascade,
  allowed     boolean not null,
  primary key (user_id, scenario_id)
);

create table if not exists public.play_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('login','start','end','classroom')),
  scenario_id text references public.scenarios(id) on delete set null,
  mode        text check (mode in ('solo','online','classroom')),
  detail      jsonb not null default '{}'::jsonb check (pg_column_size(detail) <= 1000),
  created_at  timestamptz not null default now()
);
create index if not exists play_events_user_time on public.play_events (user_id, created_at desc);
create index if not exists play_events_time on public.play_events (created_at desc);

-- 试玩名单（邀请制时只有名单里的 Google 账号能玩）
create table if not exists public.allowlist (
  email    text primary key check (email = lower(email) and char_length(email) <= 254),
  note     text check (char_length(note) <= 120),
  added_at timestamptz not null default now()
);

create table if not exists public.settings (
  id          int primary key default 1 check (id = 1),
  invite_only boolean not null default true
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ---------- 行级安全：全部打开，并收回直接读写 ----------
alter table public.scenarios       enable row level security;
alter table public.profiles        enable row level security;
alter table public.scenario_access enable row level security;
alter table public.play_events     enable row level security;
alter table public.allowlist       enable row level security;
alter table public.settings        enable row level security;
revoke all on public.scenarios, public.profiles, public.scenario_access,
              public.play_events, public.allowlist, public.settings from anon, authenticated;
-- 前端不直接读任何表，一律通过下面的函数（连自己的资料也是用 my_access 取）

-- ---------- 内部辅助 ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
                 where p.id = auth.uid() and p.role = 'admin' and p.status = 'active');
$$;

create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception '需要管理员权限' using errcode = '42501';
  end if;
end $$;

-- 新用户第一次用 Google 登录时，自动建一行资料
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, lower(new.email),
          left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)), 60))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 玩家用的函数 ----------
-- 我能不能玩、能玩哪些副本
create or replace function public.my_access() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; inv boolean; listed boolean; ok boolean;
begin
  if auth.uid() is null then raise exception '请先登录' using errcode = '42501'; end if;
  select * into me from public.profiles where id = auth.uid();
  if not found then raise exception '找不到玩家资料' using errcode = 'P0002'; end if;
  select invite_only into inv from public.settings where id = 1;
  select exists (select 1 from public.allowlist a where a.email = me.email) into listed;
  ok := me.status = 'active' and (me.role = 'admin' or not coalesce(inv, true) or listed);
  return jsonb_build_object(
    'ok', ok,
    'reason', case when me.status <> 'active' then 'banned' when not ok then 'not_invited' else null end,
    'email', me.email, 'name', me.display_name, 'admin', me.role = 'admin',
    'scenarios', coalesce((select jsonb_object_agg(s.id, ok and coalesce(a.allowed, s.default_open))
                           from public.scenarios s
                           left join public.scenario_access a on a.scenario_id = s.id and a.user_id = me.id), '{}'::jsonb));
end $$;

-- 在线心跳（游戏每 2 分钟一次；60 秒内重复的直接忽略）
create or replace function public.heartbeat(p_activity text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception '请先登录' using errcode = '42501'; end if;
  update public.profiles
     set last_seen = now(), activity = left(regexp_replace(coalesce(p_activity,''), '[<>"''`&\\]', '', 'g'), 40)
   where id = auth.uid() and (last_seen is null or last_seen < now() - interval '60 seconds');
end $$;

-- 记录一局开始 / 结束（每人每分钟最多 20 条；开局时检查副本权限；90 天前的记录会自动清掉）
create or replace function public.log_event(p_kind text, p_scenario text, p_mode text, p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare acc jsonb; recent int;
begin
  if auth.uid() is null then raise exception '请先登录' using errcode = '42501'; end if;
  if p_kind not in ('login','start','end','classroom') then raise exception '不支持的事件' using errcode = '22023'; end if;
  if p_mode is not null and p_mode not in ('solo','online','classroom') then raise exception '不支持的模式' using errcode = '22023'; end if;
  if p_detail is null or jsonb_typeof(p_detail) <> 'object' or pg_column_size(p_detail) > 1000 then p_detail := '{}'::jsonb; end if;
  select count(*) into recent from public.play_events where user_id = auth.uid() and created_at > now() - interval '1 minute';
  if recent >= 20 then raise exception '太频繁了，请稍后再试' using errcode = '54000'; end if;
  acc := public.my_access();
  if not (acc->>'ok')::boolean then raise exception '账号还没开通' using errcode = '42501'; end if;
  if p_kind = 'start' and p_scenario is not null and not coalesce((acc->'scenarios'->>p_scenario)::boolean, false) then
    raise exception '这个副本没有对你开放' using errcode = '42501';
  end if;
  -- 自动清理：大约每 50 次写入顺手删一次 90 天前的记录，资料库不会一直变大
  if random() < 0.02 then
    delete from public.play_events where created_at < now() - interval '90 days';
  end if;
  insert into public.play_events (user_id, kind, scenario_id, mode, detail)
  values (auth.uid(), p_kind,
          case when exists (select 1 from public.scenarios where id = p_scenario) then p_scenario else null end,
          p_mode, p_detail);
end $$;

-- ---------- 管理员用的函数（每个都先检查是不是管理员） ----------
create or replace function public.admin_players()
returns table (id uuid, email text, display_name text, role text, status text, note text, created_at timestamptz,
               last_seen timestamptz, activity text, online boolean, games int, finished int, last_game timestamptz,
               listed boolean, access jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return query
  select p.id, p.email, p.display_name, p.role, p.status, p.note, p.created_at, p.last_seen, p.activity,
         coalesce(p.last_seen > now() - interval '5 minutes', false),
         (select count(*)::int from public.play_events e where e.user_id = p.id and e.kind = 'start'),
         (select count(*)::int from public.play_events e where e.user_id = p.id and e.kind = 'end'),
         (select max(e.created_at) from public.play_events e where e.user_id = p.id and e.kind = 'start'),
         exists (select 1 from public.allowlist a where a.email = p.email),
         coalesce((select jsonb_object_agg(a.scenario_id, a.allowed) from public.scenario_access a where a.user_id = p.id), '{}'::jsonb)
  from public.profiles p order by p.last_seen desc nulls last, p.created_at desc;
end $$;

create or replace function public.admin_events(p_limit int default 100)
returns table (created_at timestamptz, email text, display_name text, kind text, scenario_id text, mode text, detail jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return query select e.created_at, p.email, p.display_name, e.kind, e.scenario_id, e.mode, e.detail
    from public.play_events e join public.profiles p on p.id = e.user_id
    order by e.created_at desc limit least(greatest(coalesce(p_limit,100),1),500);
end $$;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'invite_only', (select invite_only from public.settings where id = 1),
    'scenarios', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'default_open', default_open) order by sort) from public.scenarios),
    'allowlist', (select coalesce(jsonb_agg(jsonb_build_object('email', email, 'note', note) order by added_at desc), '[]'::jsonb) from public.allowlist));
end $$;

create or replace function public.admin_set_status(p_user uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if p_status not in ('active','banned') then raise exception '状态不对' using errcode = '22023'; end if;
  if p_user = auth.uid() then raise exception '不能封禁自己' using errcode = '22023'; end if;
  update public.profiles set status = p_status where id = p_user and role <> 'admin';
end $$;

create or replace function public.admin_set_note(p_user uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.profiles set note = left(p_note, 300) where id = p_user;
end $$;

-- p_allowed：true 开放 / false 关闭 / null 恢复成这个副本的默认值
create or replace function public.admin_set_access(p_user uuid, p_scenario text, p_allowed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if p_allowed is null then
    delete from public.scenario_access where user_id = p_user and scenario_id = p_scenario;
  else
    insert into public.scenario_access (user_id, scenario_id, allowed) values (p_user, p_scenario, p_allowed)
    on conflict (user_id, scenario_id) do update set allowed = excluded.allowed;
  end if;
end $$;

create or replace function public.admin_set_scenario_default(p_scenario text, p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.scenarios set default_open = coalesce(p_open, true) where id = p_scenario;
end $$;

create or replace function public.admin_set_invite_only(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.settings set invite_only = coalesce(p_on, true) where id = 1;
end $$;

-- 批量加入试玩名单：传一串 Email（逗号、空格或换行分隔都行），返回实际加入的数量
create or replace function public.admin_allowlist_add(p_emails text, p_note text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare e text; n int := 0;
begin
  perform public.require_admin();
  if char_length(p_emails) > 20000 then raise exception '一次太多了' using errcode = '22023'; end if;
  foreach e in array regexp_split_to_array(lower(coalesce(p_emails,'')), '[\s,;]+') loop
    if e ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' and char_length(e) <= 254 then
      insert into public.allowlist (email, note) values (e, left(p_note, 120)) on conflict (email) do nothing;
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.admin_allowlist_remove(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  delete from public.allowlist where email = lower(p_email);
end $$;

-- ---------- 函数执行权限：只给登录的人，匿名一律不行 ----------
revoke execute on all functions in schema public from public, anon;
grant execute on function public.my_access(), public.heartbeat(text), public.log_event(text,text,text,jsonb),
  public.admin_players(), public.admin_events(int), public.admin_overview(),
  public.admin_set_status(uuid,text), public.admin_set_note(uuid,text), public.admin_set_access(uuid,text,boolean),
  public.admin_set_scenario_default(text,boolean), public.admin_set_invite_only(boolean),
  public.admin_allowlist_add(text,text), public.admin_allowlist_remove(text)
  to authenticated;
-- 以后新建的函数也默认不对外开放
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------- 指定管理员（第一次部署后，把你的 Gmail 填进去，单独执行这一行） ----------
-- update public.profiles set role = 'admin' where email = lower('你的Gmail@gmail.com');
