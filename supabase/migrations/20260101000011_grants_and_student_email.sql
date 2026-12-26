-- ============================================================================
-- Migration: 20260101000011_grants_and_student_email.sql
-- Project: UET Societies Hub
-- Description:
--   1. Allow both @uet.edu.pk and @student.uet.edu.pk email addresses.
--   2. Grant schema/table/sequence/function privileges required by newer
--      Supabase projects (all access remains strictly enforced by RLS).
--   3. Reload PostgREST schema cache.
-- ============================================================================

-- 1. Allow @student.uet.edu.pk alongside @uet.edu.pk on public.profiles
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_email_domain;
ALTER TABLE public.profiles ADD CONSTRAINT chk_email_domain
    CHECK (LOWER(email) LIKE '%@uet.edu.pk' OR LOWER(email) LIKE '%@student.uet.edu.pk');

-- 2. Allow @student.uet.edu.pk alongside @uet.edu.pk in auth.users trigger
CREATE OR REPLACE FUNCTION public.check_uet_email_domain()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.email IS NULL OR (
        LOWER(NEW.email) NOT LIKE '%@uet.edu.pk'
        AND LOWER(NEW.email) NOT LIKE '%@student.uet.edu.pk'
    ) THEN
        RAISE EXCEPTION 'Access Denied: Only verified @uet.edu.pk or @student.uet.edu.pk email addresses are allowed to register.'
            USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Schema usage grants
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 4. Public read-only table grants for anon (RLS strictly filters rows)
GRANT SELECT ON TABLE
    public.profiles,
    public.societies,
    public.society_admins,
    public.follows,
    public.posts,
    public.post_likes,
    public.post_comments,
    public.events,
    public.event_interests,
    public.hirings,
    public.groups
TO anon;

-- 5. Full DML grants for authenticated & service_role (RLS strictly enforces access)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;

-- 6. Sequence & RPC execution grants
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

-- 7. Default privileges for any future tables/sequences/functions in public
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

-- 8. Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
