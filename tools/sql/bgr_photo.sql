-- 12/17 보스 승인 '사용자 거점 사진 올리기': 검수 대기열 (넣기만, 읽기·고치기는 관리자만)
-- 사진은 폰에서 긴 변 1280px로 줄이고 다시 그려(위치·기기 정보 지워짐) 글자(data URL)로 보냄. 별명만, 이메일·기기 번호 없음
-- 검수: 채택분은 저장소 img/up/ + data/uph.json 으로 옮기고, 검수 끝난 줄은 사진 글자를 지움(용량 0). 30일 지난 대기 사진도 지움
create table if not exists public.bgr_photo (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  sid text not null check (char_length(sid) between 8 and 40),
  course text not null check (char_length(course) between 1 and 80),
  lm text not null check (char_length(lm) between 1 and 80),
  lm_name text check (lm_name is null or char_length(lm_name) <= 120),
  nick text not null check (char_length(nick) between 2 and 12 and nick !~ '[0-9]{5,}' and nick !~ '[@/:<>]'),
  img text not null check (char_length(img) <= 600000 and (img = '' or img ~ '^data:image/(webp|jpeg);base64,')),
  w integer check (w is null or w between 1 and 2000),
  h integer check (h is null or h between 1 and 2000),
  agree boolean not null check (agree),
  build text check (build is null or char_length(build) <= 20),
  status text not null default 'new' check (status in ('new','ok','no'))
);
create index if not exists bgr_photo_new on public.bgr_photo (status, created_at);
alter table public.bgr_photo enable row level security;
drop policy if exists bgr_photo_insert_only on public.bgr_photo;
create policy bgr_photo_insert_only on public.bgr_photo for insert to anon, authenticated with check (status = 'new' and agree);
revoke all on public.bgr_photo from anon, authenticated;
grant insert (sid, course, lm, lm_name, nick, img, w, h, agree, build) on public.bgr_photo to anon, authenticated;
grant usage on sequence public.bgr_photo_id_seq to anon, authenticated;

-- 넘침 막기: 같은 별명 하루 5장, 대기 사진 전체 1,500장(약 300MB)까지
create or replace function public.bgr_photo_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from bgr_photo where nick = new.nick and created_at > now() - interval '1 day') >= 5 then
    raise exception 'too many today';
  end if;
  if (select count(*) from bgr_photo where status = 'new' and img <> '') >= 1500 then
    raise exception 'queue full';
  end if;
  return new;
end $$;
drop trigger if exists bgr_photo_guard on public.bgr_photo;
create trigger bgr_photo_guard before insert on public.bgr_photo for each row execute function public.bgr_photo_guard();

-- 되돌리기: drop table public.bgr_photo; drop function public.bgr_photo_guard();
