-- 12/2 지역 보고(지자체에 보여 줄 숫자) · 보스 '적용해'
-- Supabase hxm-mvp → SQL Editor 에 이 파일 전체를 그대로 붙여넣고 Run 한 번.
-- 표(bgr_event)는 바꾸지 않음 · 읽기 함수 하나만 새로 만듦 · 기존 통계 열쇠(bgr_secret)로만 열림
-- 세는 것: QR로 들어온 폰 수 · 방구석에서 길 코스 끝까지 걸은 횟수 · '진짜로 걸어 보기' 누른 폰 수 · 현장 완주(보내기 켠 사람만)
-- 개인을 알아볼 값은 돌려주지 않음 (코스별 합계 숫자만)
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
    select ev, zone, did, course, split_part(course, '/', 1) as city
    from bgr_event
    where at > now() - n * interval '1 day'
      and ev in ('qr', 'fin_c', 'visit_card', 'site_fin')
      and position('/' in coalesce(course, '')) > 0
  ), c as (
    select city, course,
      count(distinct did) filter (where ev = 'qr') as qr,
      count(*) filter (where ev = 'fin_c' and zone = 'in') as fin_in,
      count(*) filter (where ev = 'fin_c' and zone = 'out') as fin_out,
      count(distinct did) filter (where ev = 'visit_card') as visit,
      count(*) filter (where ev = 'site_fin') as site
    from e group by city, course
  )
  select json_build_object(
    'asof', now(), 'days', n,
    'courses', coalesce((select json_agg(c order by c.fin_in + c.qr + c.site desc) from c), '[]'::json)
  ) into r;
  return r;
end $$;
grant execute on function public.bgr_region(text, integer) to anon;
