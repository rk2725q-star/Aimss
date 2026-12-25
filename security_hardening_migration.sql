-- ═══════════════════════════════════════════════════════════════
--  Dr.AIMSS — Security Hardening Migration (RLS + Registration RPC)
--  Run in: Supabase Dashboard → SQL Editor
--
--  Fixes:
--   1. Non-recursive SECURITY DEFINER helpers (get_my_role, get_my_institution)
--      so profiles / yt_videos / rag_documents never need USING (true).
--   2. Server-side registration_codes table + verify_registration_code() RPC
--      so admin & teacher invite codes are NEVER stored in client JS.
-- ═══════════════════════════════════════════════════════════════

-- ── 1. Non-recursive role & institution helpers ─────────────────
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_institution()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT institution_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;
REVOKE ALL ON FUNCTION public.get_my_institution() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_institution() TO authenticated;

-- ── 2. Harden profiles RLS (remove USING (true) leak) ──────────
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile"
ON public.profiles FOR SELECT TO authenticated
USING (id = auth.uid());

DROP POLICY IF EXISTS "Admins can read institution profiles" ON public.profiles;
CREATE POLICY "Admins can read institution profiles"
ON public.profiles FOR SELECT TO authenticated
USING (
  institution_id = public.get_my_institution()
  AND public.get_my_role() = 'admin'
);

DROP POLICY IF EXISTS "Teachers can read student profiles in institution" ON public.profiles;
CREATE POLICY "Teachers can read student profiles in institution"
ON public.profiles FOR SELECT TO authenticated
USING (
  institution_id = public.get_my_institution()
  AND public.get_my_role() = 'teacher'
  AND role = 'student'
);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (id = auth.uid());

-- ── 3. Harden yt_videos RLS (scoped to user's institution) ────
ALTER TABLE public.yt_videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view yt_videos" ON public.yt_videos;
DROP POLICY IF EXISTS "All authenticated can view yt_videos" ON public.yt_videos;
DROP POLICY IF EXISTS "Institution members view yt_videos" ON public.yt_videos;
CREATE POLICY "Institution members view yt_videos"
ON public.yt_videos FOR SELECT TO authenticated
USING (
  upper(trim(coalesce(institution_id, ''))) = upper(trim(coalesce(public.get_my_institution(), '')))
  OR coalesce(trim(institution_id), '') = ''
  OR uploaded_by = auth.email()
);

DROP POLICY IF EXISTS "Teachers can insert yt_videos" ON public.yt_videos;
CREATE POLICY "Teachers can insert yt_videos"
ON public.yt_videos FOR INSERT TO authenticated
WITH CHECK (
  public.get_my_role() IN ('teacher', 'admin')
  AND (
    upper(trim(coalesce(institution_id, ''))) = upper(trim(coalesce(public.get_my_institution(), '')))
    OR coalesce(trim(institution_id), '') = ''
  )
);

DROP POLICY IF EXISTS "Teachers can delete yt_videos" ON public.yt_videos;
CREATE POLICY "Teachers can delete yt_videos"
ON public.yt_videos FOR DELETE TO authenticated
USING (
  uploaded_by = auth.email()
  OR (
    public.get_my_role() = 'admin'
    AND institution_id = public.get_my_institution()
  )
);

-- ── 4. Server-side Registration Code Gate (Admin & Teacher) ───
-- Store hashed or server-checked registration codes inside DB, NOT client JS.
CREATE TABLE IF NOT EXISTS public.registration_codes (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role           TEXT NOT NULL CHECK (role IN ('teacher', 'admin')),
  institution_id TEXT NOT NULL,
  code_hash      TEXT NOT NULL,
  active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (role, institution_id)
);

ALTER TABLE public.registration_codes ENABLE ROW LEVEL SECURITY;
-- Block direct table SELECT from anon/authenticated; only RPCs read it.
DROP POLICY IF EXISTS "No direct reads on registration_codes" ON public.registration_codes;
CREATE POLICY "No direct reads on registration_codes"
ON public.registration_codes FOR SELECT TO authenticated
USING (false);

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Admin sets or rotates their institution's teacher code securely
CREATE OR REPLACE FUNCTION public.set_institution_teacher_code(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inst TEXT;
BEGIN
  IF public.get_my_role() <> 'admin' THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
  v_inst := public.get_my_institution();
  IF v_inst IS NULL OR length(trim(v_inst)) < 3 OR length(trim(p_code)) < 6 THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.registration_codes (role, institution_id, code_hash, active)
  VALUES ('teacher', upper(trim(v_inst)), crypt(trim(p_code), gen_salt('bf')), TRUE)
  ON CONFLICT (role, institution_id)
  DO UPDATE SET code_hash = crypt(trim(p_code), gen_salt('bf')), active = TRUE;

  RETURN TRUE;
END;
$$;

-- Server-side verification RPC callable before signup
CREATE OR REPLACE FUNCTION public.verify_registration_code(
  p_role TEXT,
  p_code TEXT,
  p_institution_id TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  IF p_role NOT IN ('teacher', 'admin') OR p_code IS NULL OR length(trim(p_code)) < 4 THEN
    RETURN FALSE;
  END IF;

  SELECT code_hash INTO v_hash
  FROM public.registration_codes
  WHERE role = p_role
    AND active = TRUE
    AND (
      p_role = 'admin' AND institution_id IN (upper(trim(coalesce(p_institution_id, 'GLOBAL'))), 'GLOBAL')
      OR p_role = 'teacher' AND institution_id = upper(trim(coalesce(p_institution_id, '')))
    )
  LIMIT 1;

  IF v_hash IS NULL THEN
    RETURN FALSE;
  END IF;

  RETURN crypt(trim(p_code), v_hash) = v_hash;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_registration_code(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_registration_code(TEXT, TEXT, TEXT) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.set_institution_teacher_code(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_institution_teacher_code(TEXT) TO authenticated;
