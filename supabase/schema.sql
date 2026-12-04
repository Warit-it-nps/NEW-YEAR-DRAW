-- ============================================================================
-- MULTI-TENANT GIFT EXCHANGE (NEW YEAR DRAW) - COMPLETE SUPABASE SCHEMA
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Custom ENUM Types
DO $$ BEGIN
  CREATE TYPE public.global_role AS ENUM ('user', 'global_admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.event_role AS ENUM ('host', 'staff', 'participant');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.member_status AS ENUM ('pending', 'approved', 'rejected', 'kicked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.participation_type AS ENUM ('exchange', 'attend_only');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.draw_mode AS ENUM ('secret_santa', 'gift_number');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.event_status AS ENUM ('open', 'drawing', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Utility Functions
CREATE OR REPLACE FUNCTION public.crypto_rand_int(p_min integer, p_max integer)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SET search_path = public, extensions
AS $$
DECLARE
  v_bytes bytea;
  v_val bigint;
  v_range bigint;
BEGIN
  IF p_max < p_min THEN
    RAISE EXCEPTION 'Invalid range: p_max < p_min';
  END IF;
  v_range := (p_max - p_min + 1)::bigint;
  v_bytes := extensions.gen_random_bytes(4);
  v_val := (get_byte(v_bytes, 0)::bigint << 24)
         | (get_byte(v_bytes, 1)::bigint << 16)
         | (get_byte(v_bytes, 2)::bigint << 8)
         |  get_byte(v_bytes, 3)::bigint;
  RETURN p_min + (v_val % v_range)::integer;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_room_code()
RETURNS char(6)
LANGUAGE plpgsql
VOLATILE
SET search_path = public, extensions
AS $$
DECLARE
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_attempt integer := 0;
  i integer;
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    IF v_attempt > 50 THEN
      RAISE EXCEPTION 'Unable to generate unique room code';
    END IF;

    v_code := '';
    FOR i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, public.crypto_rand_int(1, 32), 1);
    END LOOP;

    IF NOT EXISTS (SELECT 1 FROM public.events WHERE room_code = v_code) THEN
      RETURN v_code::char(6);
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 3. Core Tables
CREATE TABLE public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 80),
  avatar_url text,
  global_role public.global_role NOT NULL DEFAULT 'user',
  is_banned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google', 'line')),
  provider_account_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_account_id)
);

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 100),
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  room_code char(6) NOT NULL UNIQUE DEFAULT public.generate_room_code(),
  draw_mode public.draw_mode NOT NULL DEFAULT 'secret_santa',
  status public.event_status NOT NULL DEFAULT 'open',
  current_round integer NOT NULL DEFAULT 0 CHECK (current_round >= 0),
  is_locked boolean NOT NULL DEFAULT false,
  self_reveal_open boolean NOT NULL DEFAULT false,
  require_approval boolean NOT NULL DEFAULT false,
  reveal_giver_on_gift_number boolean NOT NULL DEFAULT true,
  budget_min integer CHECK (budget_min IS NULL OR budget_min >= 0),
  budget_max integer CHECK (budget_max IS NULL OR (budget_min IS NULL OR budget_max >= budget_min)),
  budget_text text CHECK (budget_text IS NULL OR char_length(budget_text) <= 100),
  rules_text text CHECK (rules_text IS NULL OR char_length(rules_text) <= 2000),
  event_date timestamptz,
  logo_url text,
  banner_url text,
  theme_config jsonb NOT NULL DEFAULT '{
    "preset": "festive-red",
    "primary": "#E11D48",
    "secondary": "#F59E0B",
    "background": "#FFFBF5",
    "surface": "#FFFFFF",
    "text": "#1F2937"
  }'::jsonb,
  is_suspended boolean NOT NULL DEFAULT false,
  suspended_reason text,
  suspended_at timestamptz,
  drawn_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_room_code_format CHECK (room_code ~ '^[A-Z2-9]{6}$')
);

CREATE TABLE public.event_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role public.event_role NOT NULL DEFAULT 'participant',
  status public.member_status NOT NULL DEFAULT 'approved',
  participation_type public.participation_type NOT NULL DEFAULT 'exchange',
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 60),
  avatar_url text,
  wish_note text CHECK (wish_note IS NULL OR char_length(wish_note) <= 300),
  gift_brought boolean NOT NULL DEFAULT false,
  gift_received boolean NOT NULL DEFAULT false,
  brought_gift_number integer CHECK (brought_gift_number IS NULL OR brought_gift_number > 0),
  joined_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

CREATE TABLE public.draw_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  draw_round integer NOT NULL CHECK (draw_round > 0),
  drawer_member_id uuid NOT NULL REFERENCES public.event_members(id) ON DELETE CASCADE,
  target_member_id uuid NOT NULL REFERENCES public.event_members(id) ON DELETE CASCADE,
  assigned_gift_number integer CHECK (assigned_gift_number IS NULL OR assigned_gift_number > 0),
  revealed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_no_self_draw CHECK (drawer_member_id <> target_member_id),
  UNIQUE (event_id, draw_round, drawer_member_id),
  UNIQUE (event_id, draw_round, target_member_id)
);

CREATE TABLE public.event_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (char_length(action) BETWEEN 2 AND 64),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Indexes
CREATE INDEX idx_user_accounts_user_id ON public.user_accounts(user_id);
CREATE INDEX idx_events_host_user_id ON public.events(host_user_id);
CREATE INDEX idx_events_status ON public.events(status);
CREATE INDEX idx_events_is_suspended ON public.events(is_suspended) WHERE is_suspended = true;
CREATE INDEX idx_event_members_event_id ON public.event_members(event_id);
CREATE INDEX idx_event_members_user_id ON public.event_members(user_id);
CREATE INDEX idx_event_members_eligible_draw
  ON public.event_members(event_id, status, participation_type)
  WHERE status = 'approved' AND participation_type = 'exchange';
CREATE UNIQUE INDEX idx_event_members_unique_gift_number
  ON public.event_members(event_id, brought_gift_number)
  WHERE brought_gift_number IS NOT NULL;
CREATE INDEX idx_draw_assignments_event_round ON public.draw_assignments(event_id, draw_round);
CREATE INDEX idx_draw_assignments_drawer ON public.draw_assignments(drawer_member_id);
CREATE UNIQUE INDEX idx_draw_assignments_unique_gift_number
  ON public.draw_assignments(event_id, draw_round, assigned_gift_number)
  WHERE assigned_gift_number IS NOT NULL;
CREATE INDEX idx_audit_logs_event_created ON public.event_audit_logs(event_id, created_at DESC);

-- 5. Security Helper Functions
CREATE OR REPLACE FUNCTION public.is_global_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND global_role = 'global_admin' AND is_banned = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_user_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND is_banned = false
  );
$$;

CREATE OR REPLACE FUNCTION public.get_event_role(p_event_id uuid)
RETURNS public.event_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT em.role
  FROM public.event_members em
  WHERE em.event_id = p_event_id AND em.user_id = auth.uid() AND em.status = 'approved'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_view_event(p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = p_event_id
      AND em.user_id = auth.uid()
      AND em.status IN ('approved', 'pending')
  );
$$;

-- 6. Integrity & Anti-Escalation Triggers
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_event_members_updated_at
  BEFORE UPDATE ON public.event_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_user_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role'
     OR current_setting('app.bypass_guard', true) = 'on'
     OR public.is_global_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.global_role IS DISTINCT FROM OLD.global_role
     OR NEW.is_banned IS DISTINCT FROM OLD.is_banned THEN
    RAISE EXCEPTION 'Permission denied: cannot modify protected user fields';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_user_update
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_update();

CREATE OR REPLACE FUNCTION public.guard_event_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.event_role;
BEGIN
  IF current_setting('role', true) = 'service_role'
     OR current_setting('app.bypass_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF public.is_global_admin() THEN
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      NEW.suspended_at := CASE WHEN NEW.is_suspended THEN now() ELSE NULL END;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended
     OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason
     OR NEW.suspended_at IS DISTINCT FROM OLD.suspended_at
     OR NEW.host_user_id IS DISTINCT FROM OLD.host_user_id
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.current_round IS DISTINCT FROM OLD.current_round
     OR NEW.self_reveal_open IS DISTINCT FROM OLD.self_reveal_open
     OR NEW.drawn_at IS DISTINCT FROM OLD.drawn_at THEN
    RAISE EXCEPTION 'Permission denied: protected event fields cannot be updated directly';
  END IF;

  IF OLD.is_suspended THEN
    RAISE EXCEPTION 'Event is suspended by Global Admin';
  END IF;

  v_role := public.get_event_role(OLD.id);

  IF v_role = 'host' THEN
    IF OLD.status <> 'open' AND NEW.draw_mode IS DISTINCT FROM OLD.draw_mode THEN
      RAISE EXCEPTION 'Cannot change draw_mode after draw has started';
    END IF;
    IF OLD.status <> 'open'
       AND COALESCE(NEW.theme_config ->> 'drawModeUi', 'live_stage')
           IS DISTINCT FROM COALESCE(OLD.theme_config ->> 'drawModeUi', 'live_stage') THEN
      RAISE EXCEPTION 'ไม่สามารถเปลี่ยนโหมดการเปิดผลหลังจากเริ่มจับสลากแล้ว (กรุณารีเซ็ตก่อน)';
    END IF;
    RETURN NEW;
  ELSIF v_role = 'staff' THEN
    IF NEW.title IS DISTINCT FROM OLD.title
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.draw_mode IS DISTINCT FROM OLD.draw_mode
       OR NEW.require_approval IS DISTINCT FROM OLD.require_approval
       OR NEW.reveal_giver_on_gift_number IS DISTINCT FROM OLD.reveal_giver_on_gift_number
       OR NEW.budget_min IS DISTINCT FROM OLD.budget_min
       OR NEW.budget_max IS DISTINCT FROM OLD.budget_max
       OR NEW.budget_text IS DISTINCT FROM OLD.budget_text
       OR NEW.rules_text IS DISTINCT FROM OLD.rules_text
       OR NEW.event_date IS DISTINCT FROM OLD.event_date
       OR NEW.logo_url IS DISTINCT FROM OLD.logo_url
       OR NEW.banner_url IS DISTINCT FROM OLD.banner_url
       OR NEW.theme_config IS DISTINCT FROM OLD.theme_config
       OR NEW.room_code IS DISTINCT FROM OLD.room_code THEN
      RAISE EXCEPTION 'Permission denied: Event Staff can only lock/unlock room or regenerate code via RPC';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Permission denied';
END;
$$;

CREATE TRIGGER trg_guard_event_update
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_update();

CREATE OR REPLACE FUNCTION public.guard_event_member_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role public.event_role;
  v_event_status public.event_status;
  v_is_suspended boolean;
BEGIN
  IF current_setting('role', true) = 'service_role'
     OR current_setting('app.bypass_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

  SELECT status, is_suspended INTO v_event_status, v_is_suspended
  FROM public.events WHERE id = OLD.event_id;

  IF v_is_suspended THEN
    RAISE EXCEPTION 'Event is suspended';
  END IF;

  IF NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Cannot reassign event_id or user_id';
  END IF;

  v_caller_role := public.get_event_role(OLD.event_id);

  IF OLD.user_id = auth.uid() THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Cannot change your own role or membership status';
    END IF;
    IF v_event_status <> 'open' AND NEW.participation_type IS DISTINCT FROM OLD.participation_type THEN
      RAISE EXCEPTION 'Cannot change participation type after draw has started';
    END IF;
    IF v_caller_role = 'participant' AND (
      NEW.gift_brought IS DISTINCT FROM OLD.gift_brought
      OR NEW.gift_received IS DISTINCT FROM OLD.gift_received
      OR NEW.brought_gift_number IS DISTINCT FROM OLD.brought_gift_number
    ) THEN
      RAISE EXCEPTION 'Only Host or Staff can update gift check-in status';
    END IF;
    RETURN NEW;
  END IF;

  IF v_caller_role = 'host' THEN
    IF NEW.role = 'host' THEN
      RAISE EXCEPTION 'Cannot assign second host';
    END IF;
    IF v_event_status <> 'open' AND (
      NEW.participation_type IS DISTINCT FROM OLD.participation_type
      OR (OLD.status = 'approved' AND OLD.participation_type = 'exchange' AND NEW.status IN ('kicked', 'rejected'))
    ) THEN
      RAISE EXCEPTION 'Reset the draw before removing or changing exchange participants';
    END IF;
    RETURN NEW;
  END IF;

  IF v_caller_role = 'staff' THEN
    IF OLD.role IN ('host', 'staff') THEN
      RAISE EXCEPTION 'Event Staff cannot modify Host or other Staff';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Event Staff cannot change member roles';
    END IF;
    IF v_event_status <> 'open' AND (
      NEW.participation_type IS DISTINCT FROM OLD.participation_type
      OR (OLD.status = 'approved' AND OLD.participation_type = 'exchange' AND NEW.status IN ('kicked', 'rejected'))
    ) THEN
      RAISE EXCEPTION 'Cannot modify active exchange participants after draw has started';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Permission denied';
END;
$$;

CREATE TRIGGER trg_guard_event_member_update
  BEFORE UPDATE ON public.event_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_member_update();

-- 7. Row Level Security Policies
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draw_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_select_own_or_admin"
  ON public.users FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_global_admin());

CREATE POLICY "users_update_own_or_admin"
  ON public.users FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_global_admin())
  WITH CHECK (id = auth.uid() OR public.is_global_admin());

CREATE POLICY "user_accounts_select_own"
  ON public.user_accounts FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "events_select_members_or_admin"
  ON public.events FOR SELECT TO authenticated
  USING (
    public.is_global_admin()
    OR (public.is_user_active() AND public.can_view_event(id))
  );

CREATE POLICY "events_update_host_staff_or_admin"
  ON public.events FOR UPDATE TO authenticated
  USING (public.is_global_admin() OR public.get_event_role(id) IN ('host', 'staff'))
  WITH CHECK (public.is_global_admin() OR public.get_event_role(id) IN ('host', 'staff'));

CREATE POLICY "events_delete_host_or_admin"
  ON public.events FOR DELETE TO authenticated
  USING (public.is_global_admin() OR public.get_event_role(id) = 'host');

CREATE POLICY "event_members_select_same_room"
  ON public.event_members FOR SELECT TO authenticated
  USING (
    public.is_global_admin()
    OR user_id = auth.uid()
    OR (
      public.get_event_role(event_id) IS NOT NULL
      AND (status = 'approved' OR public.get_event_role(event_id) IN ('host', 'staff'))
    )
  );

CREATE POLICY "event_members_update_self_or_managers"
  ON public.event_members FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.get_event_role(event_id) IN ('host', 'staff'))
  WITH CHECK (user_id = auth.uid() OR public.get_event_role(event_id) IN ('host', 'staff'));

CREATE POLICY "event_members_delete_self_leave"
  ON public.event_members FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND role <> 'host'
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id AND e.status = 'open' AND e.is_suspended = false
    )
  );

CREATE POLICY "draw_assignments_select_own_revealed_only"
  ON public.draw_assignments FOR SELECT TO authenticated
  USING (
    revealed_at IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.event_members em
      WHERE em.id = draw_assignments.drawer_member_id
        AND em.user_id = auth.uid()
        AND em.status = 'approved'
    )
  );

CREATE POLICY "audit_logs_select_host_staff_or_admin"
  ON public.event_audit_logs FOR SELECT TO authenticated
  USING (public.is_global_admin() OR public.get_event_role(event_id) IN ('host', 'staff'));

-- 8. Transactional RPC Functions
CREATE OR REPLACE FUNCTION public.create_event(
  p_title text,
  p_description text DEFAULT NULL,
  p_draw_mode public.draw_mode DEFAULT 'secret_santa',
  p_budget_text text DEFAULT NULL,
  p_rules_text text DEFAULT NULL,
  p_event_date timestamptz DEFAULT NULL,
  p_require_approval boolean DEFAULT false,
  p_theme_config jsonb DEFAULT NULL,
  p_host_display_name text DEFAULT NULL,
  p_host_participation_type public.participation_type DEFAULT 'exchange',
  p_host_wish_note text DEFAULT NULL
)
RETURNS public.events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_event public.events;
  v_display_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_user FROM public.users WHERE id = auth.uid();
  IF NOT FOUND OR v_user.is_banned THEN
    RAISE EXCEPTION 'User account is inactive or banned';
  END IF;

  v_display_name := COALESCE(NULLIF(trim(p_host_display_name), ''), v_user.display_name);

  PERFORM set_config('app.bypass_guard', 'on', true);

  INSERT INTO public.events (
    host_user_id, title, description, draw_mode, budget_text, rules_text,
    event_date, require_approval, theme_config
  ) VALUES (
    v_user.id,
    trim(p_title),
    NULLIF(trim(p_description), ''),
    p_draw_mode,
    NULLIF(trim(p_budget_text), ''),
    NULLIF(trim(p_rules_text), ''),
    p_event_date,
    COALESCE(p_require_approval, false),
    COALESCE(p_theme_config, '{
      "preset": "festive-red",
      "primary": "#E11D48",
      "secondary": "#F59E0B",
      "background": "#FFFBF5",
      "surface": "#FFFFFF",
      "text": "#1F2937"
    }'::jsonb)
  )
  RETURNING * INTO v_event;

  INSERT INTO public.event_members (
    event_id, user_id, role, status, participation_type, display_name, avatar_url, wish_note
  ) VALUES (
    v_event.id, v_user.id, 'host', 'approved',
    COALESCE(p_host_participation_type, 'exchange'),
    v_display_name, v_user.avatar_url, NULLIF(trim(p_host_wish_note), '')
  );

  INSERT INTO public.event_audit_logs (event_id, actor_user_id, action, metadata)
  VALUES (v_event.id, v_user.id, 'EVENT_CREATED', jsonb_build_object('draw_mode', p_draw_mode));

  RETURN v_event;
END;
$$;

CREATE OR REPLACE FUNCTION public.preview_event_by_code(p_room_code text)
RETURNS TABLE (
  id uuid,
  title text,
  description text,
  draw_mode public.draw_mode,
  status public.event_status,
  is_locked boolean,
  require_approval boolean,
  budget_text text,
  rules_text text,
  event_date timestamptz,
  logo_url text,
  banner_url text,
  theme_config jsonb,
  member_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text := upper(trim(COALESCE(p_room_code, '')));
BEGIN
  IF v_code !~ '^[A-Z2-9]{6}$' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    e.id, e.title, e.description, e.draw_mode, e.status,
    e.is_locked, e.require_approval, e.budget_text, e.rules_text,
    e.event_date, e.logo_url, e.banner_url, e.theme_config,
    (SELECT count(*) FROM public.event_members em WHERE em.event_id = e.id AND em.status = 'approved') AS member_count
  FROM public.events e
  WHERE e.room_code = v_code AND e.is_suspended = false
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_event_by_code(
  p_room_code text,
  p_participation_type public.participation_type DEFAULT 'exchange',
  p_display_name text DEFAULT NULL,
  p_wish_note text DEFAULT NULL
)
RETURNS public.event_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text := upper(trim(COALESCE(p_room_code, '')));
  v_user public.users;
  v_event public.events;
  v_existing public.event_members;
  v_member public.event_members;
  v_initial_status public.member_status;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_user FROM public.users WHERE id = auth.uid();
  IF NOT FOUND OR v_user.is_banned THEN
    RAISE EXCEPTION 'User account is inactive or banned';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE room_code = v_code FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบห้องจับสลากจากรหัสนี้';
  END IF;
  IF v_event.is_suspended THEN
    RAISE EXCEPTION 'ห้องนี้ถูกระงับการใช้งานโดยผู้ดูแลระบบ';
  END IF;

  SELECT * INTO v_existing FROM public.event_members
  WHERE event_id = v_event.id AND user_id = v_user.id;

  IF FOUND THEN
    IF v_existing.status = 'kicked' THEN
      RAISE EXCEPTION 'คุณถูกนำออกจากห้องนี้แล้ว กรุณาติดต่อผู้จัดงาน';
    END IF;
    RETURN v_existing;
  END IF;

  IF v_event.is_locked THEN
    RAISE EXCEPTION 'ห้องนี้ปิดรับผู้เข้าร่วมเพิ่มแล้ว';
  END IF;

  IF v_event.status <> 'open' AND p_participation_type = 'exchange' THEN
    RAISE EXCEPTION 'ห้องนี้เริ่มจับสลากแล้ว สามารถเข้าร่วมได้เฉพาะแบบ "เข้าร่วมงานอย่างเดียว"';
  END IF;

  v_initial_status := CASE WHEN v_event.require_approval THEN 'pending' ELSE 'approved' END;

  PERFORM set_config('app.bypass_guard', 'on', true);

  INSERT INTO public.event_members (
    event_id, user_id, role, status, participation_type, display_name, avatar_url, wish_note
  ) VALUES (
    v_event.id, v_user.id, 'participant', v_initial_status, p_participation_type,
    COALESCE(NULLIF(trim(p_display_name), ''), v_user.display_name),
    v_user.avatar_url, NULLIF(trim(p_wish_note), '')
  )
  RETURNING * INTO v_member;

  RETURN v_member;
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_room_code(p_event_id uuid)
RETURNS char(6)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_role public.event_role;
  v_new_code char(6);
  v_is_suspended boolean;
BEGIN
  v_role := public.get_event_role(p_event_id);
  IF v_role NOT IN ('host', 'staff') THEN
    RAISE EXCEPTION 'เฉพาะ Host หรือ Event Staff เท่านั้นที่เปลี่ยนรหัสห้องได้';
  END IF;

  SELECT is_suspended INTO v_is_suspended FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND OR v_is_suspended THEN
    RAISE EXCEPTION 'Event not found or suspended';
  END IF;

  v_new_code := public.generate_room_code();
  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.events SET room_code = v_new_code WHERE id = p_event_id;
  INSERT INTO public.event_audit_logs (event_id, actor_user_id, action)
  VALUES (p_event_id, auth.uid(), 'CODE_REGENERATED');

  RETURN v_new_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_event_draw(p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_event public.events;
  v_members uuid[];
  v_targets uuid[];
  v_n integer;
  v_next_round integer;
  v_rand_idx integer;
  v_tmp uuid;
  v_next_gift_no integer := 1;
  v_unassigned_id uuid;
  v_gift_no integer;
  i integer;
BEGIN
  IF public.get_event_role(p_event_id) <> 'host' THEN
    RAISE EXCEPTION 'เฉพาะ Host เท่านั้นที่เริ่มการจับสลากได้';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;
  IF v_event.is_suspended THEN
    RAISE EXCEPTION 'ห้องนี้ถูกระงับการใช้งาน';
  END IF;
  IF v_event.status <> 'open' THEN
    RAISE EXCEPTION 'ห้องนี้เริ่มจับสลากไปแล้ว (กรุณารีเซ็ตก่อนหากต้องการจับใหม่)';
  END IF;

  SELECT array_agg(id ORDER BY id) INTO v_members
  FROM (
    SELECT id FROM public.event_members
    WHERE event_id = p_event_id AND status = 'approved' AND participation_type = 'exchange'
    ORDER BY id FOR UPDATE
  ) locked_members;

  v_n := COALESCE(array_length(v_members, 1), 0);
  IF v_n < 2 THEN
    RAISE EXCEPTION 'ต้องมีผู้ร่วมจับของขวัญที่ได้รับอนุมัติอย่างน้อย 2 คน (ปัจจุบันมี % คน)', v_n;
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  IF v_event.draw_mode = 'gift_number' THEN
    FOR v_unassigned_id IN
      SELECT id FROM public.event_members
      WHERE event_id = p_event_id AND status = 'approved'
        AND participation_type = 'exchange' AND brought_gift_number IS NULL
      ORDER BY extensions.gen_random_bytes(8)
    LOOP
      WHILE EXISTS (
        SELECT 1 FROM public.event_members
        WHERE event_id = p_event_id AND brought_gift_number = v_next_gift_no
      ) LOOP
        v_next_gift_no := v_next_gift_no + 1;
      END LOOP;

      UPDATE public.event_members SET brought_gift_number = v_next_gift_no WHERE id = v_unassigned_id;
      v_next_gift_no := v_next_gift_no + 1;
    END LOOP;
  END IF;

  v_targets := v_members;
  FOR i IN REVERSE v_n..2 LOOP
    v_rand_idx := public.crypto_rand_int(1, i - 1);
    v_tmp := v_targets[i];
    v_targets[i] := v_targets[v_rand_idx];
    v_targets[v_rand_idx] := v_tmp;
  END LOOP;

  v_next_round := v_event.current_round + 1;

  FOR i IN 1..v_n LOOP
    v_gift_no := NULL;
    IF v_event.draw_mode = 'gift_number' THEN
      SELECT brought_gift_number INTO v_gift_no FROM public.event_members WHERE id = v_targets[i];
    END IF;

    INSERT INTO public.draw_assignments (
      event_id, draw_round, drawer_member_id, target_member_id, assigned_gift_number
    ) VALUES (
      p_event_id, v_next_round, v_members[i], v_targets[i], v_gift_no
    );
  END LOOP;

  UPDATE public.events
  SET status = 'drawing',
      is_locked = true,
      self_reveal_open = false,
      current_round = v_next_round,
      drawn_at = now()
  WHERE id = p_event_id;

  INSERT INTO public.event_audit_logs (event_id, actor_user_id, action, metadata)
  VALUES (
    p_event_id, auth.uid(), 'DRAW_STARTED',
    jsonb_build_object('round', v_next_round, 'participants_count', v_n, 'mode', v_event.draw_mode)
  );

  RETURN jsonb_build_object(
    'event_id', p_event_id, 'round', v_next_round, 'participants_count', v_n, 'status', 'drawing'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reveal_my_draw(p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events;
  v_my_member public.event_members;
  v_assignment public.draw_assignments;
  v_target public.event_members;
  v_unrevealed_count bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;
  IF v_event.is_suspended THEN
    RAISE EXCEPTION 'ห้องนี้ถูกระงับการใช้งาน';
  END IF;
  IF v_event.status = 'open' OR v_event.current_round = 0 THEN
    RAISE EXCEPTION 'ยังไม่ได้เริ่มการจับสลาก';
  END IF;
  IF COALESCE(v_event.theme_config ->> 'drawModeUi', 'live_stage') <> 'self_draw' THEN
    RAISE EXCEPTION 'ห้องนี้ใช้โหมดจับสลากทีละคนบนหน้าจอผู้จัดงาน';
  END IF;
  IF NOT v_event.self_reveal_open THEN
    RAISE EXCEPTION 'รอผู้จัดงานกดเปิดชื่อก่อนจึงจะดูผลได้';
  END IF;

  SELECT * INTO v_my_member FROM public.event_members
  WHERE event_id = p_event_id AND user_id = auth.uid() AND status = 'approved';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'คุณไม่ได้เป็นสมาชิกที่ได้รับอนุมัติในห้องนี้';
  END IF;
  IF v_my_member.participation_type <> 'exchange' THEN
    RAISE EXCEPTION 'สถานะของคุณคือ "เข้าร่วมงานอย่างเดียว" ไม่ได้อยู่ในรายชื่อจับสลาก';
  END IF;

  SELECT * INTO v_assignment FROM public.draw_assignments
  WHERE event_id = p_event_id AND draw_round = v_event.current_round AND drawer_member_id = v_my_member.id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบสิทธิ์จับสลากของคุณในรอบนี้';
  END IF;

  IF v_assignment.revealed_at IS NULL THEN
    UPDATE public.draw_assignments SET revealed_at = now()
    WHERE id = v_assignment.id RETURNING * INTO v_assignment;

    SELECT count(*) INTO v_unrevealed_count FROM public.draw_assignments
    WHERE event_id = p_event_id AND draw_round = v_event.current_round AND revealed_at IS NULL;

    IF v_unrevealed_count = 0 THEN
      PERFORM set_config('app.bypass_guard', 'on', true);
      UPDATE public.events SET status = 'completed'
      WHERE id = p_event_id AND status = 'drawing';
    END IF;
  END IF;

  SELECT * INTO v_target FROM public.event_members WHERE id = v_assignment.target_member_id;

  IF v_event.draw_mode = 'secret_santa' THEN
    RETURN jsonb_build_object(
      'draw_mode', v_event.draw_mode,
      'draw_round', v_assignment.draw_round,
      'revealed_at', v_assignment.revealed_at,
      'target_display_name', v_target.display_name,
      'target_avatar_url', v_target.avatar_url,
      'target_wish_note', v_target.wish_note,
      'assigned_gift_number', NULL
    );
  ELSE
    RETURN jsonb_build_object(
      'draw_mode', v_event.draw_mode,
      'draw_round', v_assignment.draw_round,
      'revealed_at', v_assignment.revealed_at,
      'assigned_gift_number', v_assignment.assigned_gift_number,
      'my_brought_gift_number', v_my_member.brought_gift_number,
      'target_display_name', CASE WHEN v_event.reveal_giver_on_gift_number THEN v_target.display_name ELSE NULL END,
      'target_avatar_url', CASE WHEN v_event.reveal_giver_on_gift_number THEN v_target.avatar_url ELSE NULL END
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_event_draw(p_event_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events;
BEGIN
  IF public.get_event_role(p_event_id) <> 'host' THEN
    RAISE EXCEPTION 'เฉพาะ Host เท่านั้นที่รีเซ็ตการจับสลากได้';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND OR v_event.is_suspended THEN
    RAISE EXCEPTION 'Event not found or suspended';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  DELETE FROM public.draw_assignments
  WHERE event_id = p_event_id AND draw_round = v_event.current_round;

  UPDATE public.events
  SET status = 'open',
      is_locked = false,
      self_reveal_open = false,
      drawn_at = NULL
  WHERE id = p_event_id;

  INSERT INTO public.event_audit_logs (event_id, actor_user_id, action, metadata)
  VALUES (p_event_id, auth.uid(), 'DRAW_RESET', jsonb_build_object('reset_round', v_event.current_round));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_event_draw_progress(p_event_id uuid)
RETURNS TABLE (
  member_id uuid,
  display_name text,
  avatar_url text,
  brought_gift_number integer,
  gift_brought boolean,
  gift_received boolean,
  has_revealed boolean,
  revealed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round integer;
BEGIN
  IF NOT (public.is_global_admin() OR public.get_event_role(p_event_id) IN ('host', 'staff')) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT current_round INTO v_round FROM public.events WHERE id = p_event_id;

  RETURN QUERY
  SELECT
    em.id AS member_id, em.display_name, em.avatar_url,
    em.brought_gift_number, em.gift_brought, em.gift_received,
    (da.revealed_at IS NOT NULL) AS has_revealed, da.revealed_at
  FROM public.event_members em
  LEFT JOIN public.draw_assignments da
    ON da.event_id = em.event_id AND da.draw_round = v_round AND da.drawer_member_id = em.id
  WHERE em.event_id = p_event_id AND em.status = 'approved' AND em.participation_type = 'exchange'
  ORDER BY em.display_name ASC;
END;
$$;

-- 8.9 Global Admin: Suspend / Unsuspend Event Atomically with Audit Log
CREATE OR REPLACE FUNCTION public.admin_set_event_suspension(
  p_event_id uuid,
  p_is_suspended boolean,
  p_reason text DEFAULT NULL
)
RETURNS public.events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events;
BEGIN
  IF NOT public.is_global_admin() THEN
    RAISE EXCEPTION 'Permission denied: Global Admin required';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.events
  SET is_suspended = p_is_suspended,
      suspended_reason = CASE WHEN p_is_suspended THEN NULLIF(trim(p_reason), '') ELSE NULL END,
      suspended_at = CASE WHEN p_is_suspended THEN now() ELSE NULL END
  WHERE id = p_event_id
  RETURNING * INTO v_event;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  INSERT INTO public.event_audit_logs (event_id, actor_user_id, action, metadata)
  VALUES (
    p_event_id,
    auth.uid(),
    CASE WHEN p_is_suspended THEN 'EVENT_SUSPENDED' ELSE 'EVENT_UNSUSPENDED' END,
    jsonb_build_object('reason', NULLIF(trim(p_reason), ''))
  );

  RETURN v_event;
END;
$$;

-- 8.10 Global Admin: Ban / Unban User Atomically with Audit Log
CREATE OR REPLACE FUNCTION public.admin_set_user_ban(
  p_user_id uuid,
  p_is_banned boolean
)
RETURNS public.users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.users;
BEGIN
  IF NOT public.is_global_admin() THEN
    RAISE EXCEPTION 'Permission denied: Global Admin required';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'ไม่สามารถระงับบัญชีของตัวเองได้';
  END IF;

  SELECT * INTO v_target FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF v_target.global_role = 'global_admin' THEN
    RAISE EXCEPTION 'ไม่สามารถระงับบัญชี Global Admin อื่นได้';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.users
  SET is_banned = p_is_banned
  WHERE id = p_user_id
  RETURNING * INTO v_target;

  INSERT INTO public.event_audit_logs (event_id, actor_user_id, action, metadata)
  VALUES (
    NULL,
    auth.uid(),
    CASE WHEN p_is_banned THEN 'USER_BANNED' ELSE 'USER_UNBANNED' END,
    jsonb_build_object('target_user_id', p_user_id, 'target_name', v_target.display_name)
  );

  RETURN v_target;
END;
$$;

-- 8.11 Host/Staff Live Stage: Reveal ONE participant at a time (Concurreny-Safe)
CREATE OR REPLACE FUNCTION public.host_reveal_member_draw(
  p_event_id uuid,
  p_drawer_member_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_event public.events;
  v_last_target_id uuid;
  v_assignment public.draw_assignments;
  v_drawer public.event_members;
  v_target public.event_members;
  v_remaining bigint;
BEGIN
  IF public.get_event_role(p_event_id) NOT IN ('host', 'staff') THEN
    RAISE EXCEPTION 'เฉพาะ Host หรือ Event Staff เท่านั้นที่กดจับสลากบนเวทีได้';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;
  IF v_event.is_suspended THEN
    RAISE EXCEPTION 'ห้องนี้ถูกระงับการใช้งาน';
  END IF;
  IF v_event.status = 'open' OR v_event.current_round = 0 THEN
    RAISE EXCEPTION 'กรุณากดเริ่มการจับสลากก่อนเปิดผลบนเวที';
  END IF;
  IF COALESCE(v_event.theme_config ->> 'drawModeUi', 'live_stage') = 'self_draw' THEN
    RAISE EXCEPTION 'ไม่สามารถเปิดชื่อคนอื่นบนเวทีได้ในโหมดต่างคนต่างกด';
  END IF;

  IF p_drawer_member_id IS NOT NULL THEN
    SELECT * INTO v_assignment
    FROM public.draw_assignments
    WHERE event_id = p_event_id
      AND draw_round = v_event.current_round
      AND drawer_member_id = p_drawer_member_id
      AND revealed_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'สมาชิกคนนี้จับสลากไปแล้ว หรือไม่ได้อยู่ในวงจับสลาก';
    END IF;
  ELSE
    -- Relay Chain Mode (A -> C, next drawer is C -> D, ... closing back to A via Sattolo single cycle!)
    SELECT target_member_id INTO v_last_target_id
    FROM public.draw_assignments
    WHERE event_id = p_event_id
      AND draw_round = v_event.current_round
      AND revealed_at IS NOT NULL
    ORDER BY revealed_at DESC
    LIMIT 1;

    IF v_last_target_id IS NOT NULL THEN
      SELECT * INTO v_assignment
      FROM public.draw_assignments
      WHERE event_id = p_event_id
        AND draw_round = v_event.current_round
        AND drawer_member_id = v_last_target_id
        AND revealed_at IS NULL
      FOR UPDATE;
    END IF;

    -- First draw of round (or fallback if Host previously overrode order): pick random unrevealed
    IF v_assignment.id IS NULL THEN
      SELECT * INTO v_assignment
      FROM public.draw_assignments
      WHERE event_id = p_event_id
        AND draw_round = v_event.current_round
        AND revealed_at IS NULL
      ORDER BY extensions.gen_random_bytes(8)
      LIMIT 1
      FOR UPDATE;
    END IF;

    IF NOT FOUND OR v_assignment.id IS NULL THEN
      RAISE EXCEPTION 'จับสลากครบทุกคนในรอบนี้แล้ว!';
    END IF;
  END IF;

  UPDATE public.draw_assignments
  SET revealed_at = now()
  WHERE id = v_assignment.id
  RETURNING * INTO v_assignment;

  SELECT count(*) INTO v_remaining
  FROM public.draw_assignments
  WHERE event_id = p_event_id
    AND draw_round = v_event.current_round
    AND revealed_at IS NULL;

  IF v_remaining = 0 THEN
    PERFORM set_config('app.bypass_guard', 'on', true);
    UPDATE public.events SET status = 'completed'
    WHERE id = p_event_id AND status = 'drawing';
  END IF;

  SELECT * INTO v_drawer FROM public.event_members WHERE id = v_assignment.drawer_member_id;
  SELECT * INTO v_target FROM public.event_members WHERE id = v_assignment.target_member_id;

  RETURN jsonb_build_object(
    'draw_mode', v_event.draw_mode,
    'draw_round', v_assignment.draw_round,
    'revealed_at', v_assignment.revealed_at,
    'remaining_count', v_remaining,
    'drawer_member_id', v_drawer.id,
    'drawer_display_name', v_drawer.display_name,
    'drawer_avatar_url', v_drawer.avatar_url,
    'target_member_id', v_target.id,
    'target_display_name', v_target.display_name,
    'target_avatar_url', v_target.avatar_url,
    'target_wish_note', v_target.wish_note,
    'assigned_gift_number', v_assignment.assigned_gift_number
  );
END;
$$;

-- 8.12 Live Stage Revealed Feed (Returns ONLY already-revealed pairs in current round)
CREATE OR REPLACE FUNCTION public.get_stage_draw_feed(p_event_id uuid)
RETURNS TABLE (
  drawer_member_id uuid,
  drawer_display_name text,
  drawer_avatar_url text,
  target_member_id uuid,
  target_display_name text,
  target_avatar_url text,
  target_wish_note text,
  assigned_gift_number integer,
  revealed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events;
  v_role public.event_role;
BEGIN
  v_role := public.get_event_role(p_event_id);
  IF NOT (public.is_global_admin() OR v_role IS NOT NULL) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- In private self_draw mode, only Host/Staff cannot peek either; return empty feed
  IF COALESCE(v_event.theme_config ->> 'drawModeUi', 'live_stage') = 'self_draw' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    d.id AS drawer_member_id,
    d.display_name AS drawer_display_name,
    d.avatar_url AS drawer_avatar_url,
    t.id AS target_member_id,
    t.display_name AS target_display_name,
    t.avatar_url AS target_avatar_url,
    t.wish_note AS target_wish_note,
    da.assigned_gift_number,
    da.revealed_at
  FROM public.draw_assignments da
  JOIN public.event_members d ON d.id = da.drawer_member_id
  JOIN public.event_members t ON t.id = da.target_member_id
  WHERE da.event_id = p_event_id
    AND da.draw_round = v_event.current_round
    AND da.revealed_at IS NOT NULL
  ORDER BY da.revealed_at DESC;
END;
$$;

-- 8.13 Host ONLY: Open or Close Self-Draw Result Viewing (self_draw mode)
CREATE OR REPLACE FUNCTION public.host_set_self_reveal_open(
  p_event_id uuid,
  p_open boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events;
BEGIN
  IF public.get_event_role(p_event_id) <> 'host' THEN
    RAISE EXCEPTION 'เฉพาะ Host เท่านั้นที่สั่งเปิด/ปิดการดูผลจับสลากได้';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND OR v_event.is_suspended THEN
    RAISE EXCEPTION 'Event not found or suspended';
  END IF;

  IF v_event.status = 'open' OR v_event.current_round = 0 THEN
    RAISE EXCEPTION 'กรุณากดเริ่มจับสลากก่อนกดเปิดชื่อ';
  END IF;

  IF COALESCE(v_event.theme_config ->> 'drawModeUi', 'live_stage') <> 'self_draw' THEN
    RAISE EXCEPTION 'ปุ่มนี้ใช้ได้เฉพาะโหมดต่างคนต่างกดเท่านั้น';
  END IF;

  PERFORM set_config('app.bypass_guard', 'on', true);

  UPDATE public.events
  SET self_reveal_open = p_open
  WHERE id = p_event_id;

  INSERT INTO public.event_audit_logs (event_id, actor_user_id, action, metadata)
  VALUES (
    p_event_id,
    auth.uid(),
    CASE WHEN p_open THEN 'SELF_REVEAL_OPENED' ELSE 'SELF_REVEAL_CLOSED' END,
    jsonb_build_object('round', v_event.current_round)
  );

  RETURN p_open;
END;
$$;

REVOKE ALL ON FUNCTION public.create_event FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_event TO authenticated;
REVOKE ALL ON FUNCTION public.preview_event_by_code FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.preview_event_by_code TO anon, authenticated;
REVOKE ALL ON FUNCTION public.join_event_by_code FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_event_by_code TO authenticated;
REVOKE ALL ON FUNCTION public.regenerate_room_code FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.regenerate_room_code TO authenticated;
REVOKE ALL ON FUNCTION public.start_event_draw FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_event_draw TO authenticated;
REVOKE ALL ON FUNCTION public.reveal_my_draw FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reveal_my_draw TO authenticated;
REVOKE ALL ON FUNCTION public.reset_event_draw FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_event_draw TO authenticated;
REVOKE ALL ON FUNCTION public.get_event_draw_progress FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_event_draw_progress TO authenticated;
REVOKE ALL ON FUNCTION public.admin_set_event_suspension FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_event_suspension TO authenticated;
REVOKE ALL ON FUNCTION public.admin_set_user_ban FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_user_ban TO authenticated;
REVOKE ALL ON FUNCTION public.host_reveal_member_draw FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.host_reveal_member_draw TO authenticated;
REVOKE ALL ON FUNCTION public.get_stage_draw_feed FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_stage_draw_feed TO authenticated;
REVOKE ALL ON FUNCTION public.host_set_self_reveal_open FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.host_set_self_reveal_open TO authenticated;

-- 8.11 Explicit Table & Schema Privileges (Required on hardened Supabase PG15+ projects)
-- All authenticated operations remain strictly enforced by RLS + Guard Triggers.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

GRANT SELECT, UPDATE ON public.users TO authenticated;
GRANT SELECT ON public.user_accounts TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.events TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.event_members TO authenticated;
GRANT SELECT ON public.draw_assignments TO authenticated;
GRANT SELECT ON public.event_audit_logs TO authenticated;

-- 9. Supabase Storage Bucket & RLS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-assets', 'event-assets', true, 1048576,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "event_assets_public_read"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'event-assets');

CREATE POLICY "event_assets_host_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'event-assets'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.get_event_role(((storage.foldername(name))[1])::uuid) = 'host'
  );

CREATE POLICY "event_assets_host_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'event-assets'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.get_event_role(((storage.foldername(name))[1])::uuid) = 'host'
  );

CREATE POLICY "event_assets_host_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'event-assets'
    AND (
      public.is_global_admin()
      OR (
        (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND public.get_event_role(((storage.foldername(name))[1])::uuid) = 'host'
      )
    )
  );
