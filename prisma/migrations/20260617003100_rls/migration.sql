-- C1: Structural tenant isolation via Postgres Row-Level Security.
--
-- Design: the app connects as the NON-OWNER role `arcitools_app`, which is always
-- subject to RLS. The owner role (migrations/provisioning) bypasses RLS and is
-- infra-only. Each request wraps queries in a transaction that does
--   SELECT set_config('app.current_user_id', '<uuid>', true);
-- Policies match rows to that setting. Unset setting -> NULL -> default DENY.
--
-- fx_rates is the single GLOBAL table: no RLS, read-only to the app role.

-- Helper note: current_setting(..., true) returns NULL (not error) when unset.

-- ---------- users (self-row) ----------
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON "users"
  USING ("id" = current_setting('app.current_user_id', true)::uuid)
  WITH CHECK ("id" = current_setting('app.current_user_id', true)::uuid);

-- ---------- per-user tables (user_id scoped) ----------
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'accounts', 'categories', 'transactions', 'budget_allocations',
    'category_month_state', 'goals', 'recurring_rules', 'payee_category_map',
    'ai_insights', 'ai_threads'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I '
      || 'USING ("user_id" = current_setting(''app.current_user_id'', true)::uuid) '
      || 'WITH CHECK ("user_id" = current_setting(''app.current_user_id'', true)::uuid);',
      t
    );
  END LOOP;
END
$$;

-- ---------- ai_messages (scoped via parent thread) ----------
ALTER TABLE "ai_messages" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ai_messages"
  USING ("thread_id" IN (
    SELECT "id" FROM "ai_threads"
    WHERE "user_id" = current_setting('app.current_user_id', true)::uuid))
  WITH CHECK ("thread_id" IN (
    SELECT "id" FROM "ai_threads"
    WHERE "user_id" = current_setting('app.current_user_id', true)::uuid));

-- ---------- privileges ----------
-- Ensure the app role can DML the per-user tables (RLS still filters rows).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO arcitools_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO arcitools_app;

-- fx_rates: global + read-only for the app role (writes via feed/admin only).
REVOKE INSERT, UPDATE, DELETE ON "fx_rates" FROM arcitools_app;
