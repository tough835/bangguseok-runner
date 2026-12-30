-- 되돌리기: bgr_retention.sql 로 켠 자동 삭제를 끔 (이미 지워진 자료는 돌아오지 않음)
-- 급하면 첫 세 줄만으로 지우기가 멈춤. 통계 1년 삭제(bgr_event_retention_1y)는 그대로 둠
begin;
select cron.unschedule('bgr_photo_retention_30d');
select cron.unschedule('bgr_course_sub_retention_1y');
select cron.unschedule('bgr_feedback_retention_1y');
drop trigger if exists bgr_mark_reviewed on public.bgr_course_sub;
drop trigger if exists bgr_mark_handled  on public.bgr_feedback;
drop function if exists public.bgr_mark_reviewed();
drop function if exists public.bgr_mark_handled();
alter table public.bgr_course_sub drop column if exists reviewed_at;   -- 적힌 검토한 날·처리한 날도 함께 없어짐
alter table public.bgr_feedback   drop column if exists handled_at;
commit;
