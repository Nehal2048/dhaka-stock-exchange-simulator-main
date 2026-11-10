-- OWNER-REVIEW ONLY. Dashboard: make EXISTING bucket private FIRST.
-- This file never updates storage.buckets or changes unrelated bucket policies.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $body$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='profile-avatars' AND public=false
   AND file_size_limit=2097152 AND allowed_mime_types @> ARRAY['image/jpeg','image/png','image/webp']::text[]
   AND allowed_mime_types <@ ARRAY['image/jpeg','image/png','image/webp']::text[]) THEN
   RAISE EXCEPTION 'Existing profile-avatars must be PRIVATE with reviewed 2 MB/MIME limits';
 END IF;
 IF has_table_privilege('anon','storage.objects','TRUNCATE') OR has_table_privilege('authenticated','storage.objects','TRUNCATE') THEN
  RAISE EXCEPTION 'Storage client TRUNCATE grant requires separate owner review; RLS cannot protect it';
 END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='storage.objects'::regclass) THEN RAISE EXCEPTION 'Storage RLS is not enabled'; END IF;
END $body$;
-- Restrictive boundaries protect this bucket even if an unrelated broad
-- permissive policy exists. Other buckets retain their existing policies.
CREATE POLICY toha_avatar_owner_boundary ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
USING (bucket_id <> 'profile-avatars' OR
 name ~* ('^' || (SELECT auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$'))
WITH CHECK (bucket_id <> 'profile-avatars' OR
 name ~* ('^' || (SELECT auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$'));
CREATE POLICY toha_avatar_no_anon ON storage.objects AS RESTRICTIVE FOR ALL TO anon
USING (bucket_id <> 'profile-avatars') WITH CHECK (bucket_id <> 'profile-avatars');
CREATE POLICY toha_avatar_immutable_object ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
USING (bucket_id <> 'profile-avatars') WITH CHECK (bucket_id <> 'profile-avatars');
CREATE POLICY toha_avatar_insert ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='profile-avatars' AND
 name ~* ('^' || (SELECT auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$'));
CREATE POLICY toha_avatar_select ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='profile-avatars' AND
 name ~* ('^' || (SELECT auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$'));
CREATE POLICY toha_avatar_delete ON storage.objects FOR DELETE TO authenticated
USING (bucket_id='profile-avatars' AND
 name ~* ('^' || (SELECT auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$'));
COMMIT;
