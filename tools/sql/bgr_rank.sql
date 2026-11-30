-- 11/30 코스 랭킹 (보스 승인: 코스 id · 완주 날짜 · 완주 시간 · 별명만, 위치·기기 정보 없음)
-- Supabase hxm-mvp 에 한 번 실행. 표는 넣기만(정해진 칸만), 읽기는 bgr_rank_get 함수로만.
create table if not exists public.bgr_rank (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  course text not null check (char_length(course) between 1 and 60),
  act text not null check (act in ('foot','bike')),
  day date not null,
  sec integer not null check (sec between 60 and 86400),
  nick text not null check (char_length(nick) between 2 and 12 and nick !~ '[0-9]{5,}' and nick !~ '[@/:<>]'),
  build text check (build is null or char_length(build) <= 20)
);
create unique index if not exists bgr_rank_uniq on public.bgr_rank (course, act, day, nick, sec);
create index if not exists bgr_rank_course on public.bgr_rank (course, act, sec);
alter table public.bgr_rank enable row level security;
drop policy if exists bgr_rank_insert_only on public.bgr_rank;
create policy bgr_rank_insert_only on public.bgr_rank for insert to anon, authenticated
  with check (day between (now() at time zone 'Asia/Seoul')::date - 2 and (now() at time zone 'Asia/Seoul')::date + 1);
revoke all on public.bgr_rank from anon, authenticated;
grant insert (course, act, day, sec, nick, build) on public.bgr_rank to anon, authenticated;
grant usage on sequence public.bgr_rank_id_seq to anon, authenticated;

create or replace function public.bgr_rank_get(c text, a text default 'foot', mine integer default null)
returns json language sql stable security definer set search_path = public as $$
  with r as (select * from bgr_rank where course = c and act = a),
  med as (select percentile_cont(0.5) within group (order by sec) m, count(*) n from r),
  ok as (select r.* from r, med where med.n < 5 or r.sec >= med.m * 0.6),   -- 너무 빠른 기록(가운데 값의 60% 미만) 빼기
  best as (select distinct on (nick) nick, sec, day from ok order by nick, sec, id),
  pio as (select nick, day from bgr_rank where course = c order by id limit 1)
  select json_build_object(
    'n', (select count(*) from ok),
    'runners', (select count(*) from best),
    'top', coalesce((select json_agg(json_build_object('nick', nick, 'sec', sec, 'day', day) order by sec) from (select * from best order by sec limit 10) t), '[]'::json),
    'pio', (select json_build_object('nick', nick, 'day', day) from pio),
    'rank', case when mine is null then null else (select count(*) + 1 from best where sec < mine) end
  );
$$;
revoke all on function public.bgr_rank_get(text, text, integer) from public;
grant execute on function public.bgr_rank_get(text, text, integer) to anon, authenticated;
