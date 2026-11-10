-- SELECT ONLY: verify metadata after manually making bucket private and policies up.
SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='profile-avatars';
SELECT policyname,permissive,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='storage' AND tablename='objects' AND policyname LIKE 'toha_avatar_%';
-- EXPECT: public=false; 2 MB and exact MIME list; six policies (three permissive
-- owned-folder allow rules, three restrictive bucket boundaries/no-overwrite).
-- Cross-user/anonymous upload/read/delete tests must use real distinct JWTs in a
-- disposable Supabase environment before enabling uploads. Metadata queries alone
-- do not establish signed-URL or Storage API behavior.

SELECT r.role_name,has_table_privilege(r.role_name,'storage.objects','TRUNCATE') AS can_truncate
FROM (VALUES ('anon'),('authenticated')) r(role_name);
-- Both must be false; row policies cannot protect a table-wide TRUNCATE.
