-- ============================================================================
-- Migration: 20260101000013_event_registrations_and_fixes.sql
-- Project: UET Societies Hub
-- Description:
--   1. Create public.event_registrations table so both Web & Android store
--      full event registrations (individual/team, team name, notes, status).
--   2. Add RLS policies enforcing strict privacy: students see only their own
--      registrations; society presidents/admins & system admins see all
--      registrations for their events.
--   3. Add SECURITY DEFINER helper RPCs for safe registration counts (no PII).
--   4. Re-assert strict INSERT RLS on public.posts and public.events so only
--      society admins/presidents or system admins can publish.
--   5. Apply explicit grants and reload PostgREST schema cache.
-- ============================================================================

-- 1. CREATE EVENT REGISTRATIONS TABLE
CREATE TABLE IF NOT EXISTS public.event_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    participation_type TEXT NOT NULL DEFAULT 'individual'
        CHECK (participation_type IN ('individual', 'team')),
    team_name TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'registered'
        CHECK (status IN ('registered', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_registrations_event_status
    ON public.event_registrations(event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_registrations_user
    ON public.event_registrations(user_id);

DROP TRIGGER IF EXISTS trg_event_registrations_updated_at ON public.event_registrations;
CREATE TRIGGER trg_event_registrations_updated_at
BEFORE UPDATE ON public.event_registrations
FOR EACH ROW EXECUTE FUNCTION public.update_timestamp();

-- 2. SECURITY HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.is_event_manager(
    p_event_id UUID,
    p_user_id UUID DEFAULT auth.uid()
)
RETURNS BOOLEAN AS $$
DECLARE
    v_society_id UUID;
BEGIN
    IF p_user_id IS NULL THEN
        RETURN FALSE;
    END IF;
    IF public.is_system_admin(p_user_id) THEN
        RETURN TRUE;
    END IF;

    SELECT society_id INTO v_society_id FROM public.events WHERE id = p_event_id;
    IF v_society_id IS NOT NULL AND public.is_society_admin(v_society_id, p_user_id) THEN
        RETURN TRUE;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_event_registration_count(p_event_id UUID)
RETURNS INTEGER AS $$
BEGIN
    RETURN (
        SELECT COUNT(*)::INTEGER
        FROM public.event_registrations
        WHERE event_id = p_event_id AND status = 'registered'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_event_registration_counts(p_event_ids UUID[])
RETURNS TABLE (event_id UUID, registration_count BIGINT) AS $$
BEGIN
    RETURN QUERY
    SELECT er.event_id, COUNT(*)::BIGINT AS registration_count
    FROM public.event_registrations er
    WHERE er.event_id = ANY(p_event_ids)
      AND er.status = 'registered'
    GROUP BY er.event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- 3. STRICT RLS ON EVENT REGISTRATIONS
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "event_registrations_select_policy" ON public.event_registrations;
DROP POLICY IF EXISTS "event_registrations_insert_policy" ON public.event_registrations;
DROP POLICY IF EXISTS "event_registrations_update_policy" ON public.event_registrations;
DROP POLICY IF EXISTS "event_registrations_delete_policy" ON public.event_registrations;

CREATE POLICY "event_registrations_select_policy"
ON public.event_registrations FOR SELECT
TO authenticated
USING (
    auth.uid() = user_id
    OR public.is_event_manager(event_id, auth.uid())
);

CREATE POLICY "event_registrations_insert_policy"
ON public.event_registrations FOR INSERT
TO authenticated
WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = event_registrations.event_id
          AND (
              e.is_public = TRUE
              OR public.is_society_member(e.society_id, auth.uid())
              OR public.is_society_admin(e.society_id, auth.uid())
          )
    )
);

CREATE POLICY "event_registrations_update_policy"
ON public.event_registrations FOR UPDATE
TO authenticated
USING (
    auth.uid() = user_id
    OR public.is_event_manager(event_id, auth.uid())
)
WITH CHECK (
    auth.uid() = user_id
    OR public.is_event_manager(event_id, auth.uid())
);

CREATE POLICY "event_registrations_delete_policy"
ON public.event_registrations FOR DELETE
TO authenticated
USING (
    auth.uid() = user_id
    OR public.is_event_manager(event_id, auth.uid())
);

-- 4. RE-ASSERT STRICT RBAC ON POSTS & EVENTS INSERT (SOCIETY ADMINS / SYSTEM ADMIN ONLY)
DROP POLICY IF EXISTS "posts_insert_policy" ON public.posts;
CREATE POLICY "posts_insert_policy"
ON public.posts FOR INSERT
TO authenticated
WITH CHECK (
    public.is_society_admin(society_id, auth.uid())
    AND author_id = auth.uid()
);

DROP POLICY IF EXISTS "events_insert_policy" ON public.events;
CREATE POLICY "events_insert_policy"
ON public.events FOR INSERT
TO authenticated
WITH CHECK (
    public.is_society_admin(society_id, auth.uid())
);

-- 5. GRANTS (RLS strictly enforces row access)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_registrations TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.event_registrations TO service_role;

GRANT EXECUTE ON FUNCTION public.is_event_manager(UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_event_registration_count(UUID) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_event_registration_counts(UUID[]) TO anon, authenticated, service_role;

-- 6. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
