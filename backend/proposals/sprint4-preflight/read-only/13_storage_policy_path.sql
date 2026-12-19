BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';
WITH config AS (
 SELECT NULLIF(current_setting('supautils.policy_grants',true),'')::jsonb AS policy_grants
)
SELECT current_user AS execution_role,
 coalesce((policy_grants -> current_user) ? 'storage.objects',false) AS explicit_managed_policy_grant,
 to_regclass('storage.objects') IS NOT NULL AS storage_objects_present,
 EXISTS (SELECT FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
  AND policyname='f17_active_avatar_account') AS proposed_policy_already_present
FROM config;
ROLLBACK;
