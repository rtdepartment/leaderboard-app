-- Close the first season as 2025-26 and start 2026-27.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> Run.
-- All existing games stay linked to season 1, which becomes "2025-26".
begin;

update seasons
set name = '2025-26',
    start_date = '2025-09-01',
    end_date = '2026-08-31',
    is_current = false
where id = 1;

insert into seasons (name, start_date, is_current)
select '2026-27', '2026-09-01', true
where not exists (select 1 from seasons where name = '2026-27');

commit;

select id, name, start_date, end_date, is_current,
       (select count(*) from games g where g.season_id = s.id) as games
from seasons s
order by start_date;
