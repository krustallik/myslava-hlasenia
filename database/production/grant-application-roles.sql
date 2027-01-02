-- Run as the DBA after the current canonical migrations. Re-run after future
-- schema changes so runtime grants remain an explicit, reviewed allowlist.
BEGIN;

DO $$
DECLARE
  relation_name TEXT;
  sequence_name TEXT;
  database_name TEXT := current_database();
  reserved_roles TEXT[] := ARRAY[
    'myslava_migrator', 'myslava_runtime', 'myslava_bootstrap'
  ];
  application_role_count INTEGER;
BEGIN
  IF session_user = ANY (reserved_roles) OR current_user = ANY (reserved_roles) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'Refusing to apply application grants while connected as an application role';
  END IF;

  SELECT count(*)
    INTO application_role_count
    FROM pg_roles
   WHERE rolname = ANY (reserved_roles)
     AND (rolname = 'myslava_bootstrap' OR rolcanlogin)
     AND NOT rolsuper
     AND NOT rolcreatedb
     AND NOT rolcreaterole
     AND NOT rolreplication
     AND NOT rolbypassrls
     AND NOT rolinherit;

  IF application_role_count <> cardinality(reserved_roles) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'Application roles are missing or have unsafe role-level attributes';
  END IF;

  -- Reject membership in either direction. The member direction is the
  -- privilege-escalation boundary: NOINHERIT does not prevent SET ROLE.
  IF EXISTS (
    SELECT 1
      FROM pg_auth_members AS membership
      JOIN pg_roles AS granted_role ON granted_role.oid = membership.roleid
      JOIN pg_roles AS member_role ON member_role.oid = membership.member
     WHERE granted_role.rolname = ANY (reserved_roles)
        OR member_role.rolname = ANY (reserved_roles)
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'Application roles must not have role memberships';
  END IF;

  EXECUTE format('GRANT CONNECT ON DATABASE %I TO myslava_migrator, myslava_runtime, myslava_bootstrap', database_name);
  EXECUTE format('REVOKE CREATE, TEMPORARY ON DATABASE %I FROM PUBLIC, myslava_runtime, myslava_bootstrap', database_name);
  REVOKE CREATE ON SCHEMA public FROM PUBLIC;
  REVOKE CREATE ON SCHEMA public FROM myslava_runtime, myslava_bootstrap;
  GRANT USAGE, CREATE ON SCHEMA public TO myslava_migrator;
  GRANT USAGE ON SCHEMA public TO myslava_runtime, myslava_bootstrap;

  FOREACH relation_name IN ARRAY ARRAY[
    'schema_migrations', 'light_points', 'admins', 'admin_refresh_sessions',
    'import_batches', 'admin_activity_logs', 'import_batch_rows',
    'inventory_audit_events', 'app_settings',
    'reports', 'report_photos', 'report_events', 'report_emails', 'site_visits', 'admin_preferences',
    'contact_verification_challenges', 'contact_verification_rate_limits', 'contact_verification_deliveries'
  ] LOOP
    IF to_regclass(format('public.%I', relation_name)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I OWNER TO myslava_migrator', relation_name);
      -- Also takes back every privilege on single columns.
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', relation_name);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM myslava_runtime, myslava_bootstrap', relation_name);
    END IF;
  END LOOP;

  FOREACH sequence_name IN ARRAY ARRAY[
    'light_points_id_seq', 'admins_id_seq', 'import_batches_id_seq',
    'admin_activity_logs_id_seq', 'import_batch_rows_id_seq',
    'inventory_audit_events_id_seq', 'reports_id_seq', 'report_events_id_seq', 'report_emails_id_seq'
  ] LOOP
    IF to_regclass(format('public.%I', sequence_name)) IS NOT NULL THEN
      EXECUTE format('ALTER SEQUENCE public.%I OWNER TO myslava_migrator', sequence_name);
      EXECUTE format('REVOKE ALL ON SEQUENCE public.%I FROM PUBLIC', sequence_name);
      EXECUTE format('REVOKE ALL ON SEQUENCE public.%I FROM myslava_runtime, myslava_bootstrap', sequence_name);
    END IF;
  END LOOP;

  IF to_regprocedure('public.canonical_inventory_number(text)') IS NOT NULL THEN
    ALTER FUNCTION public.canonical_inventory_number(text) OWNER TO myslava_migrator;
  END IF;

  IF to_regclass('public.schema_migrations') IS NOT NULL THEN
    GRANT SELECT ON TABLE public.schema_migrations TO myslava_runtime;
  END IF;

  IF to_regclass('public.light_points') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.light_points TO myslava_runtime;
    GRANT USAGE, SELECT ON SEQUENCE public.light_points_id_seq TO myslava_runtime;
  END IF;
  IF to_regclass('public.admins') IS NOT NULL THEN
    GRANT SELECT (id, username, password_hash, full_name, is_active, created_at) ON TABLE public.admins TO myslava_runtime;
    -- An administrator may add another one; the first of them may change passwords and delete the others.
    GRANT UPDATE (password_hash), DELETE ON TABLE public.admins TO myslava_runtime;
    GRANT INSERT (username, password_hash, full_name, is_active) ON TABLE public.admins TO myslava_runtime;
    GRANT USAGE ON SEQUENCE public.admins_id_seq TO myslava_runtime;
    -- The server command that creates the first administrator or replaces a forgotten password.
    GRANT SELECT (id, username), UPDATE (password_hash) ON TABLE public.admins TO myslava_bootstrap;
    GRANT INSERT (username, password_hash, full_name) ON TABLE public.admins TO myslava_bootstrap;
    GRANT USAGE ON SEQUENCE public.admins_id_seq TO myslava_bootstrap;
  END IF;
  IF to_regclass('public.admin_refresh_sessions') IS NOT NULL THEN
    GRANT SELECT (admin_id), DELETE ON TABLE public.admin_refresh_sessions TO myslava_bootstrap;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_refresh_sessions TO myslava_runtime;
  END IF;
  IF to_regclass('public.app_settings') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.app_settings TO myslava_runtime;
  END IF;
  IF to_regclass('public.import_batches') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.import_batches TO myslava_runtime;
    GRANT USAGE, SELECT ON SEQUENCE public.import_batches_id_seq TO myslava_runtime;
  END IF;
  IF to_regclass('public.import_batch_rows') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.import_batch_rows TO myslava_runtime;
    GRANT USAGE, SELECT ON SEQUENCE public.import_batch_rows_id_seq TO myslava_runtime;
  END IF;
  IF to_regclass('public.admin_activity_logs') IS NOT NULL THEN
    GRANT SELECT, INSERT ON TABLE public.admin_activity_logs TO myslava_runtime;
    GRANT USAGE, SELECT ON SEQUENCE public.admin_activity_logs_id_seq TO myslava_runtime;
    GRANT INSERT (admin_id, action, entity_type, entity_id, details) ON TABLE public.admin_activity_logs TO myslava_bootstrap;
    GRANT USAGE ON SEQUENCE public.admin_activity_logs_id_seq TO myslava_bootstrap;
  END IF;
  IF to_regclass('public.inventory_audit_events') IS NOT NULL THEN
    GRANT SELECT, INSERT ON TABLE public.inventory_audit_events TO myslava_runtime;
    GRANT USAGE, SELECT ON SEQUENCE public.inventory_audit_events_id_seq TO myslava_runtime;
  END IF;
  IF to_regclass('public.reports') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reports TO myslava_runtime;
    GRANT USAGE, SELECT ON SEQUENCE public.reports_id_seq TO myslava_runtime;
  END IF;
  IF to_regclass('public.report_photos') IS NOT NULL THEN
    -- A stored photograph is never exchanged, only published, hidden or deleted.
    GRANT SELECT, INSERT, DELETE, UPDATE (is_public) ON TABLE public.report_photos TO myslava_runtime;
  END IF;
  IF to_regclass('public.report_events') IS NOT NULL THEN
    -- The history can be added to, but not rewritten.
    GRANT SELECT, INSERT ON TABLE public.report_events TO myslava_runtime;
    GRANT USAGE, SELECT ON SEQUENCE public.report_events_id_seq TO myslava_runtime;
  END IF;
  IF to_regclass('public.report_emails') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.report_emails TO myslava_runtime;
    GRANT USAGE, SELECT ON SEQUENCE public.report_emails_id_seq TO myslava_runtime;
  END IF;
  IF to_regclass('public.site_visits') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.site_visits TO myslava_runtime;
  END IF;
  IF to_regclass('public.admin_preferences') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.admin_preferences TO myslava_runtime;
  END IF;
  IF to_regclass('public.contact_verification_challenges') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.contact_verification_challenges TO myslava_runtime;
  END IF;
  IF to_regclass('public.contact_verification_rate_limits') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.contact_verification_rate_limits TO myslava_runtime;
  END IF;
  IF to_regclass('public.contact_verification_deliveries') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.contact_verification_deliveries TO myslava_runtime;
  END IF;
END
$$;

COMMIT;
