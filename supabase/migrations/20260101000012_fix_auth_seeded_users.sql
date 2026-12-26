-- ============================================================================
-- Migration: 20260101000012_fix_auth_seeded_users.sql
-- Project: UET Societies Hub
-- Description: Fix GoTrue 500 ("Database error querying schema") caused by
--              NULL token columns / missing auth.identities rows on manually
--              seeded auth.users, and seed verified Student & ACM President
--              accounts for live testing.
-- ============================================================================

-- 1. Fix NULL string columns on all existing auth.users rows (GoTrue requirement)
UPDATE auth.users
SET
    confirmation_token = COALESCE(confirmation_token, ''),
    recovery_token = COALESCE(recovery_token, ''),
    email_change_token_new = COALESCE(email_change_token_new, ''),
    email_change = COALESCE(email_change, ''),
    email_change_token_current = COALESCE(email_change_token_current, ''),
    reauthentication_token = COALESCE(reauthentication_token, ''),
    phone_change = COALESCE(phone_change, ''),
    phone_change_token = COALESCE(phone_change_token, ''),
    is_sso_user = COALESCE(is_sso_user, FALSE),
    is_anonymous = COALESCE(is_anonymous, FALSE);

-- 2. Ensure admin@uet.edu.pk has an auth.identities row (required by GoTrue sign-in)
INSERT INTO auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
)
SELECT
    u.id,
    u.id,
    u.id::text,
    jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
    'email',
    now(),
    now(),
    now()
FROM auth.users u
WHERE u.email = 'admin@uet.edu.pk'
AND NOT EXISTS (
    SELECT 1 FROM auth.identities i WHERE i.user_id = u.id AND i.provider = 'email'
);

-- 3. Seed Student (2022cs101@uet.edu.pk / Student@123) and ACM President (president.acm@uet.edu.pk / President@123)
DO $$
DECLARE
    v_student_id UUID := '00000000-0000-0000-0000-000000000002';
    v_president_id UUID := '00000000-0000-0000-0000-000000000003';
    v_acm_id UUID := '11111111-1111-1111-1111-111111111111';
BEGIN
    -- Student account
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = '2022cs101@uet.edu.pk') THEN
        INSERT INTO auth.users (
            instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
            confirmation_token, recovery_token, email_change_token_new, email_change,
            email_change_token_current, reauthentication_token, phone_change, phone_change_token,
            raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at
        ) VALUES (
            '00000000-0000-0000-0000-000000000000', v_student_id, 'authenticated', 'authenticated',
            '2022cs101@uet.edu.pk', crypt('Student@123', gen_salt('bf')), now(),
            '', '', '', '', '', '', '', '',
            '{"provider":"email","providers":["email"]}',
            '{"full_name":"Muhammad Junaid","roll_number":"2022-CS-101","department":"Computer Science","semester":6}',
            FALSE, FALSE, now(), now()
        );

        INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
        VALUES (
            v_student_id, v_student_id, v_student_id::text,
            jsonb_build_object('sub', v_student_id::text, 'email', '2022cs101@uet.edu.pk', 'email_verified', true, 'phone_verified', false),
            'email', now(), now(), now()
        ) ON CONFLICT DO NOTHING;
    END IF;

    -- ACM President account
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'president.acm@uet.edu.pk') THEN
        INSERT INTO auth.users (
            instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
            confirmation_token, recovery_token, email_change_token_new, email_change,
            email_change_token_current, reauthentication_token, phone_change, phone_change_token,
            raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at
        ) VALUES (
            '00000000-0000-0000-0000-000000000000', v_president_id, 'authenticated', 'authenticated',
            'president.acm@uet.edu.pk', crypt('President@123', gen_salt('bf')), now(),
            '', '', '', '', '', '', '', '',
            '{"provider":"email","providers":["email"]}',
            '{"full_name":"Hamza Ali","roll_number":"2021-CS-45","department":"Computer Science","semester":8}',
            FALSE, FALSE, now(), now()
        );

        INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
        VALUES (
            v_president_id, v_president_id, v_president_id::text,
            jsonb_build_object('sub', v_president_id::text, 'email', 'president.acm@uet.edu.pk', 'email_verified', true, 'phone_verified', false),
            'email', now(), now(), now()
        ) ON CONFLICT DO NOTHING;
    END IF;

    -- Assign ACM President role if ACM society exists
    IF EXISTS (SELECT 1 FROM public.societies WHERE id = v_acm_id)
       AND EXISTS (SELECT 1 FROM public.profiles WHERE id = v_president_id) THEN
        INSERT INTO public.society_admins (society_id, user_id, role)
        VALUES (v_acm_id, v_president_id, 'president')
        ON CONFLICT (society_id, user_id) DO UPDATE SET role = 'president';
    END IF;
END $$;
