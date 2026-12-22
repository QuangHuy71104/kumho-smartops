select ksops_practice.extend_roster();
select ksops_practice.cover_driver_absences();
select ksops_practice.advance_clock();
-- pg_cron uses UTC on Supabase. Extend the horizon at 00:05 in Vietnam.
select cron.schedule('ksops-practice-daily-roster','5 17 * * *','select ksops_practice.extend_roster()');
select cron.schedule('ksops-practice-trip-clock','*/15 * * * *','select ksops_practice.cover_driver_absences(); select ksops_practice.advance_clock()');
