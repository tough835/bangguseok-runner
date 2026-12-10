-- 12/10 bgr_stats: 폰 번호 없는 기록(did = 'anon' · 바깥 운동·현장 완주)은 사람 수(사용자·재방문·앱판)에서 뺌. 횟수(시작·완료·거리)는 그대로 셈. 바뀐 곳은 count(distinct did) → count(distinct nullif(did, 'anon')), first_seen 에 anon 제외 두 가지뿐
CREATE OR REPLACE FUNCTION public.bgr_stats(key text, days integer DEFAULT 14)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r json; tz text := 'Asia/Seoul'; d0 date := (now() at time zone tz)::date;
begin
  if not exists (select 1 from bgr_secret where k = key) then raise exception 'denied'; end if;
  days := least(greatest(days, 7), 90);
  with e as (select *, (at at time zone tz)::date as dd from bgr_event where at > now() - interval '120 days'),
  first_seen as (select did, min(dd) f from e where did <> 'anon' group by did),
  daily as (
    select g.d::date as d,
      (select count(distinct nullif(did, 'anon')) from e where dd = g.d) users,
      (select count(*) from first_seen where f = g.d) new_users,
      (select count(*) from e where dd = g.d and ev = 'start') starts,
      (select count(*) from e where dd = g.d and ev = 'finish') finishes
    from generate_series(d0 - (days - 1), d0, interval '1 day') g(d)),
  ret as (
    select
      round(100.0 * count(*) filter (where exists (select 1 from e x where x.did = fs.did and x.dd = fs.f + 1)) / nullif(count(*) filter (where fs.f <= d0 - 1), 0)) d1,
      round(100.0 * count(*) filter (where exists (select 1 from e x where x.did = fs.did and x.dd between fs.f + 7 and fs.f + 13)) / nullif(count(*) filter (where fs.f <= d0 - 7), 0)) d7
    from first_seen fs where fs.f > d0 - 60)
  select json_build_object(
    'asof', now(),
    'dau', (select count(distinct nullif(did, 'anon')) from e where dd = d0),
    'wau', (select count(distinct nullif(did, 'anon')) from e where dd > d0 - 7),
    'mau', (select count(distinct nullif(did, 'anon')) from e where dd > d0 - 30),
    'total_users', (select count(*) from first_seen),
    'starts7', (select count(*) from e where ev = 'start' and dd > d0 - 7),
    'finishes7', (select count(*) from e where ev = 'finish' and dd > d0 - 7),
    'km30', (select round(coalesce(sum(km), 0)::numeric, 1) from e where ev = 'finish' and dd > d0 - 30),
    'up30', (select round(coalesce(sum(up_m), 0)::numeric) from e where ev = 'finish' and dd > d0 - 30),
    'conquers30', (select count(*) from e where ev = 'conquer' and dd > d0 - 30),
    'ret', (select row_to_json(ret) from ret),
    'daily', (select json_agg(daily order by d) from daily),
    'courses', (select json_agg(t) from (select course, count(*) n from e where ev = 'finish' and dd > d0 - 30 and course is not null group by course order by n desc limit 10) t),
    'acts', (select json_agg(t) from (select act, count(*) n from e where ev = 'finish' and dd > d0 - 30 group by act order by n desc) t),
    'zones', (select json_agg(t) from (select zone, count(*) n from e where ev = 'start' and dd > d0 - 30 group by zone order by n desc) t),
    'plats', (select json_agg(t) from (select plat, count(distinct nullif(did, 'anon')) n from e where dd > d0 - 30 group by plat order by n desc) t)
  ) into r;
  return r;
end $function$;
