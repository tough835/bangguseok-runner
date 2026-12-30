-- 12/30 보스 승인 '둘 다 진행': 방침에 적은 보관 기간이 지난 자료를 매일 저절로 지움 (통계 1년은 이미 있음: bgr_event_retention_1y)
--   · 검수 전 거점 사진(status 'new')            : 올린 지 30일  (사진은 표의 img 칸에 글자로 들어 있어 줄을 지우면 함께 지워짐. 저장소 파일 없음)
--   · 승인되지 않은 코스 신청(status 'no')       : 검토한 날(reviewed_at)부터 1년
--   · 의견·신고(status 가 'new' 가 아닌 것)      : 처리한 날(handled_at)부터 1년
--   지우지 않음: 채택된 사진('ok'), 올라간 코스('ok'), 아직 검토 안 한 신청('wait'), 아직 처리 안 한 의견('new'), 랭킹(bgr_rank)
--   검토·처리한 날은 status 를 바꾸는 순간 저절로 적힘 → 검토·처리 뒤 status 를 꼭 바꿔야 1년이 세어짐
-- 켜기 전에 셈: 지금 지워질 자료가 1건이라도 있으면 통째로 멈추고 아무것도 안 바뀜
begin;
alter table public.bgr_course_sub add column if not exists reviewed_at timestamptz;
alter table public.bgr_feedback   add column if not exists handled_at  timestamptz;

create or replace function public.bgr_mark_reviewed() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.reviewed_at := case when new.status = 'wait' then null else now() end;
  elsif new.status is distinct from old.status then new.reviewed_at := case when new.status = 'wait' then null else now() end;
  end if;
  return new;
end $$;
create or replace function public.bgr_mark_handled() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.handled_at := case when new.status = 'new' then null else now() end;
  elsif new.status is distinct from old.status then new.handled_at := case when new.status = 'new' then null else now() end;
  end if;
  return new;
end $$;
drop trigger if exists bgr_mark_reviewed on public.bgr_course_sub;
create trigger bgr_mark_reviewed before insert or update on public.bgr_course_sub for each row execute function public.bgr_mark_reviewed();
drop trigger if exists bgr_mark_handled on public.bgr_feedback;
create trigger bgr_mark_handled before insert or update on public.bgr_feedback for each row execute function public.bgr_mark_handled();

do $$
declare p int; s int; f int;
begin
  select count(*) into p from public.bgr_photo      where status = 'new'  and created_at  < now() - interval '30 days';
  select count(*) into s from public.bgr_course_sub where status = 'no'   and reviewed_at < now() - interval '1 year';
  select count(*) into f from public.bgr_feedback   where status <> 'new' and handled_at  < now() - interval '1 year';
  if p + s + f > 0 then raise exception '지금 지워질 자료가 있어 켜지 않음: 사진 % · 코스 신청 % · 의견 %', p, s, f; end if;
end $$;

select cron.schedule('bgr_photo_retention_30d',     '22 19 * * *', $$delete from public.bgr_photo where status = 'new' and created_at < now() - interval '30 days'$$);
select cron.schedule('bgr_course_sub_retention_1y', '27 19 * * *', $$delete from public.bgr_course_sub where status = 'no' and reviewed_at < now() - interval '1 year'$$);
select cron.schedule('bgr_feedback_retention_1y',   '32 19 * * *', $$delete from public.bgr_feedback where status <> 'new' and handled_at < now() - interval '1 year'$$);
commit;
