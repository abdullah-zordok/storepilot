delete from labs_storepilot.workspaces where expires_at<=now();
delete from labs_storepilot.rate_limits where created_at < now()-interval '1 hour';
