-- 12/10 지역 보고 2판 (지자체에 보여 줄 숫자) · bgr_region 을 같은 이름으로 바꿔 씀(앱·stats.html 주소 그대로)
-- Supabase hxm-mvp → SQL Editor 에 이 파일 전체를 붙여넣고 Run 한 번. (먼저 통계표_고침_SQL_붙여넣기.sql 이 들어가 있어야 새 기록이 쌓임)
-- 표(bgr_event)는 바꾸지 않음 · 읽기 함수만 고침 · 기존 통계 열쇠(bgr_secret)로만 열림 · 개인을 알아볼 값은 돌려주지 않음(합계 숫자만)
-- 2판에서 늘어난 것
--   코스별: 시작 수·시작한 폰 수(start_c) · 완주율(fin_c ÷ start_c) · 카드 본 폰 수(view) · 🎁 딱지 본/누른 폰 수(promo_v/promo_t) · 재방문 폰 수(다른 날 또 시작)
--   지역별: 시간대(0~23시)·요일(일~토) 분포, 재방문 비율 — 한국 시간 기준
--   바깥 운동 기록(12/10 보스 결정)은 폰 번호 없이(did = 'anon') 날짜만 옴 → '폰 수'에는 안 넣고 '_out' 칸에 건수로 따로 셈 · 시간대에서도 뺌(요일은 셈)
--   5 미만 숨김은 화면(stats.html)에서 함 (보스는 작은 숫자도 봐야 하므로 서버는 그대로 줌)
-- 1판과 같은 칸(qr · fin_in · fin_out · visit · site)은 그대로 둠 → 예전 화면도 깨지지 않음
create or replace function public.bgr_region(key text, days integer default 90)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare r json; n integer;
begin
  if not exists (select 1 from bgr_secret where k = key) then raise exception 'denied'; end if;
  n := least(greatest(coalesce(days, 90), 7), 366);
  with e as (
    select ev, zone, did, course, split_part(course, '/', 1) as city,
      (at at time zone 'Asia/Seoul') as kt
    from bgr_event
    where at > now() - n * interval '1 day'
      and ev in ('qr', 'fin_c', 'visit_card', 'site_fin', 'start_c', 'view', 'promo_v', 'promo_t')
      and position('/' in coalesce(course, '')) > 0
  ), rv as (   -- 같은 코스를 다른 날 또 시작한 폰
    select course, did from e where ev = 'start_c' and did <> 'anon'
    group by course, did having count(distinct kt::date) >= 2
  ), c as (
    select e.city, e.course,
      count(distinct did) filter (where ev = 'qr' and did <> 'anon') as qr,
      count(*) filter (where ev = 'qr' and did = 'anon') as qr_out,
      count(*) filter (where ev = 'fin_c' and zone = 'in') as fin_in,
      count(*) filter (where ev = 'fin_c' and zone = 'out') as fin_out,
      count(distinct did) filter (where ev = 'visit_card' and did <> 'anon') as visit,
      count(*) filter (where ev = 'site_fin') as site,
      count(*) filter (where ev = 'start_c') as starts,
      count(distinct did) filter (where ev = 'start_c' and did <> 'anon') as users,
      count(*) filter (where ev = 'start_c' and did = 'anon') as starts_out,
      count(*) filter (where ev = 'fin_c') as fins,
      count(distinct did) filter (where ev = 'view' and did <> 'anon') as views,
      count(*) filter (where ev = 'view' and did = 'anon') as views_out,
      count(distinct did) filter (where ev = 'promo_v' and did <> 'anon') as promo_v,
      count(*) filter (where ev = 'promo_v' and did = 'anon') as promo_v_out,
      count(distinct did) filter (where ev = 'promo_t' and did <> 'anon') as promo_t,
      count(*) filter (where ev = 'promo_t' and did = 'anon') as promo_t_out,
      (select count(*) from rv where rv.course = e.course) as revisit
    from e group by e.city, e.course
  ), t as (   -- 시간대·요일: 시각이 실제로 남는 기록만(시작·완주·QR·카드 누름). 날짜만 보내는 view·promo·site_fin 은 뺌
    select city, kt, did from e where ev in ('start_c', 'fin_c', 'qr', 'visit_card')
  ), act as (   -- 지역 재방문: 그 지역 코스를 서로 다른 날 2번 넘게 쓴 폰 ÷ 그 지역 코스를 쓴 폰
    select city, did, count(distinct kt::date) as d from e
    where ev in ('start_c', 'fin_c', 'qr', 'visit_card') and did <> 'anon' group by city, did
  ), g as (
    select city,
      (select json_agg(coalesce(h.n, 0) order by s.i) from generate_series(0, 23) s(i)
         left join (select extract(hour from kt)::int as i, count(*) as n from t where t.city = x.city and t.did <> 'anon' group by 1) h on h.i = s.i) as hours,
      (select json_agg(coalesce(w.n, 0) order by s.i) from generate_series(0, 6) s(i)
         left join (select extract(dow from kt)::int as i, count(*) as n from t where t.city = x.city group by 1) w on w.i = s.i) as dow,
      (select count(*) from act where act.city = x.city) as users,
      (select count(*) from act where act.city = x.city and act.d >= 2) as back
    from (select distinct city from e) x
  )
  select json_build_object(
    'asof', now(), 'days', n, 'v', 3,
    'courses', coalesce((select json_agg(c order by c.fin_in + c.qr + c.site + c.starts desc) from c), '[]'::json),
    'cities', coalesce((select json_agg(g) from g), '[]'::json)
  ) into r;
  return r;
end $$;
grant execute on function public.bgr_region(text, integer) to anon;
-- 확인: select bgr_region('열쇠', 30);  → 'v': 2 와 'cities' 가 보이면 끝
