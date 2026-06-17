-- Creates the non-owner application role.
-- The app connects as this role so Postgres Row-Level Security (C1) is ENFORCED:
-- non-owner roles are always subject to RLS policies. The owner role
-- (arcitools_owner) runs migrations and owns the tables.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'arcitools_app') THEN
    CREATE ROLE arcitools_app LOGIN PASSWORD 'arcitools_app';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE arcitools TO arcitools_app;
GRANT USAGE ON SCHEMA public TO arcitools_app;

-- Table/sequence grants for objects created later by migrations.
ALTER DEFAULT PRIVILEGES FOR ROLE arcitools_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO arcitools_app;
ALTER DEFAULT PRIVILEGES FOR ROLE arcitools_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO arcitools_app;
