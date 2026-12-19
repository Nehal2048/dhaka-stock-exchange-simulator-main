BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

-- Optional. Run only if 01 reports the tracking table present and readable.
-- Project owners should review descriptive migration names privately before sharing.
SELECT s.version, to_jsonb(s)->>'name' AS name
FROM supabase_migrations.schema_migrations s ORDER BY s.version DESC LIMIT 100;

ROLLBACK;
