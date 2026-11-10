-- OWNER-REVIEW rollback: removes only these policies. NEVER makes bucket public.
BEGIN;
DROP POLICY toha_avatar_insert ON storage.objects;
DROP POLICY toha_avatar_select ON storage.objects;
DROP POLICY toha_avatar_delete ON storage.objects;
DROP POLICY toha_avatar_immutable_object ON storage.objects;
DROP POLICY toha_avatar_no_anon ON storage.objects;
DROP POLICY toha_avatar_owner_boundary ON storage.objects;
COMMIT;
