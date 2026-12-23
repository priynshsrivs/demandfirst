-- Once an hour, remove expired workspaces, old counters and guest accounts.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('demandfirst-sweep', '17 * * * *', 'select app.sweep()');
