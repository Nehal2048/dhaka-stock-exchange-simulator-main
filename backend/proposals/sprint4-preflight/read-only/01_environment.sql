BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

SELECT statement_timestamp() AS captured_at, current_user AS inspection_role,
 current_setting('server_version_num')::integer AS server_version_num,
 current_setting('transaction_read_only') AS read_only,
 to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS migration_history_present,
 to_regnamespace('f17_private') IS NOT NULL AS f17_schema_present,
 (SELECT has_table_privilege(current_user,c.oid,'SELECT')
   FROM pg_class c WHERE c.oid=to_regclass('supabase_migrations.schema_migrations')) AS history_readable,
 (SELECT has_column_privilege(current_user,c.oid,'email','SELECT')
   FROM pg_class c WHERE c.oid=to_regclass('auth.users')
     AND EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attname='email' AND NOT a.attisdropped)) AS owner_auth_email_read,
 (SELECT has_column_privilege(current_user,c.oid,'last_sign_in_at','SELECT')
   FROM pg_class c WHERE c.oid=to_regclass('auth.users')
     AND EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attname='last_sign_in_at' AND NOT a.attisdropped)) AS owner_auth_last_sign_in_read;

ROLLBACK;
