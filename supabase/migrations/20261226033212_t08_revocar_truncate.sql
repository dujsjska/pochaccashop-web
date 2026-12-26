-- T-08: anon y authenticated no necesitan TRUNCATE (y TRUNCATE ignora RLS).
-- La API REST no lo expone; esto es defensa en profundidad. No cambia SELECT/INSERT/UPDATE/DELETE.

revoke truncate on all tables in schema public from anon, authenticated;

-- Para que las tablas nuevas no vuelvan a heredarlo
alter default privileges for role postgres in schema public revoke truncate on tables from anon, authenticated;
