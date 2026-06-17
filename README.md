# arcitoolsbudget

Global, multi-currency personal-finance budgeting with **manual entry (no bank sync)**, a single
engine that powers three budgeting methods, and an AI layer that reasons over structured data.

Plan: [`docs/plans/2026-06-14-feat-hybrid-budgeting-engine-and-ai-layer-plan.md`](docs/plans/2026-06-14-feat-hybrid-budgeting-engine-and-ai-layer-plan.md).

## Status — Phase 1 (Lean) core

| Area | State |
|---|---|
| Money core (minor units, banker's rounding, FX) | ✅ built + unit-tested |
| Budget engine (flexible tracking, carryover, balances) | ✅ built + unit-tested |
| Postgres schema + Row-Level Security (per-user isolation) | ✅ built + integration-tested |
| Service layer (accounts, categories, transactions, budget, reports) | ✅ built + integration-tested |
| Manual-entry UI | ⏳ deferred |
| Auth (Clerk) | ⏳ dev shim only (keys needed) |
| AI layer | ⏳ Phase 2 |

**50 tests** green (33 unit, 17 integration on Postgres).

## Architecture

- **`src/lib/money/`** — all money is integer **minor units** (`bigint`); a per-currency exponent
  map is the single source of scale. FX converts account→base at 10 dp, rounded **half-even** at
  write time; aggregates sum stored values so reports reconcile to the cent.
- **`src/lib/engine/`** — pure, DB-agnostic derivations (`category_month_state` carryover per method,
  flexible-tracking view, account balance, monthly summary). Reused by reports **and** future AI
  read-tools so chat numbers == report numbers.
- **`src/server/`** — `withUser()` opens a transaction and sets a transaction-local
  `app.current_user_id`; Postgres **RLS** policies enforce tenant isolation (the app connects as a
  non-owner role that is always RLS-subject). Services are typed, zod-validated, framework-agnostic.

## Develop

```bash
npm install
cp .env.example .env        # points at the Docker Postgres below
npm run db:up               # start Postgres (Docker), port 5433
npm run db:migrate          # apply migrations (schema + RLS)

npm run test:unit           # pure-function tests (no DB)
npm run test:integration    # integration tests (needs db:up)
npm run test:all            # both

npm run dev                 # Next.js dev server
npm run build               # production build
```

### Database roles (RLS)

`docker-compose.yml` provisions two roles: `arcitools_owner` (migrations/admin, bypasses RLS) and
`arcitools_app` (the app runtime, **always** subject to RLS). `fx_rates` is the one global table —
read-only to the app role.
