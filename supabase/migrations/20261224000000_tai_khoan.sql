-- Vai trò người dùng
create type public.user_role as enum ('khach', 'nhan_vien', 'chu_tiem');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'khach',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

create policy "Người dùng chỉ đọc hồ sơ của mình"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

-- Hồ sơ cho tài khoản đã có, rồi tự tạo hồ sơ khách cho tài khoản mới
insert into public.profiles (id, role)
select id, 'khach'
from auth.users
on conflict (id) do nothing;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role)
  values (new.id, 'khach')
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user()
  from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Đếm số lần thử theo khóa, cửa sổ thời gian; chỉ service_role gọi được
create table public.auth_rate_limits (
  bucket text primary key,
  attempts integer not null check (attempts > 0),
  window_started_at timestamptz not null default now()
);

alter table public.auth_rate_limits enable row level security;

revoke all on table public.auth_rate_limits from anon, authenticated;
grant select, insert, update, delete on table public.auth_rate_limits to service_role;

create or replace function public.consume_auth_attempt(
  p_bucket text,
  p_max integer,
  p_window_seconds integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_row public.auth_rate_limits%rowtype;
  v_retry integer;
begin
  if p_bucket is null or char_length(p_bucket) not between 1 and 200 then
    raise exception 'Khóa giới hạn không hợp lệ' using errcode = '22023';
  end if;

  if p_max is null or p_max not between 1 and 10000 then
    raise exception 'Giới hạn số lần thử không hợp lệ' using errcode = '22023';
  end if;

  if p_window_seconds is null
     or p_window_seconds not between 1 and 604800 then
    raise exception 'Khoảng thời gian giới hạn không hợp lệ' using errcode = '22023';
  end if;

  insert into public.auth_rate_limits as r (bucket, attempts, window_started_at)
  values (p_bucket, 1, v_now)
  on conflict (bucket) do update set
    attempts = case
      when r.window_started_at <= v_now - make_interval(secs => p_window_seconds)
        then 1
      else r.attempts + 1
    end,
    window_started_at = case
      when r.window_started_at <= v_now - make_interval(secs => p_window_seconds)
        then v_now
      else r.window_started_at
    end
  returning * into v_row;

  if v_row.attempts > p_max then
    v_retry := greatest(
      1,
      ceil(
        extract(
          epoch from (
            v_row.window_started_at
            + make_interval(secs => p_window_seconds)
            - v_now
          )
        )
      )::integer
    );
    return jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', v_retry
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'retry_after_seconds', 0
  );
end;
$$;

revoke all on function public.consume_auth_attempt(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_auth_attempt(text, integer, integer)
  to service_role;
