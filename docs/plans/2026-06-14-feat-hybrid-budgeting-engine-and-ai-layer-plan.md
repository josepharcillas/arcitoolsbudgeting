---
title: Hybrid Budgeting Engine + AI Layer (arcitoolsbudgeting)
type: feat
status: active
date: 2026-06-14
origin: docs/brainstorms/2026-06-14-arcitoolsbudgeting-features-brainstorm.md
reviewed: 2026-06-14 (architecture-strategist, code-simplicity-reviewer, security-sentinel)
---

# ✨ Hybrid Budgeting Engine + AI Layer

## Overview

Build **arcitoolsbudgeting**: a global, multi-currency personal-finance web app with **manual transaction entry (no bank sync)**, a **single flexible engine that powers three budgeting methods** (envelope/zero-based, safe-to-spend, flexible tracking), and an **AI layer** (auto-categorization, NL chat, insights/advice, forecasting + anomaly alerts) that reasons over structured user data.

Build strategy is **A — engine first, AI layered** (see brainstorm: `docs/brainstorms/2026-06-14-arcitoolsbudgeting-features-brainstorm.md`).

> **Technical review applied (2026-06-14).** This revision incorporates findings from architecture, simplicity, and security reviews. The biggest changes: (1) a leaner, sequenced phase plan that reaches the week-2 retention test faster, (2) hard **money/currency invariants** and **engine derivation semantics** specified up front, (3) a **security & data-protection** section with structural per-user isolation as a Phase-1 requirement.

## Problem Statement

Top apps force a tradeoff: YNAB has the best method (zero-based) but **no AI**; Copilot/Monarch have AI but lean on **bank sync** (costly, fragile, regionally limited). No app combines a **method-flexible** engine with **strong AI** on a **manual-entry, no-sync** foundation.

**The central risk (carried from brainstorm):** manual entry + no sync is the #1 churn driver. AI labels transactions but does not reduce *entry* effort. Success = users still entering transactions past **week 2** — so the plan is sequenced to test that as early as possible.

## Proposed Solution

One set of primitives — accounts, transactions, categories, per-category-per-period budget amounts, recurring flags, goals — plus a per-user `budget_method` setting and a set of **derivation functions**. The "method" is rules + headline metrics over the same data:

| Method | Enforce sum-to-income? | Rollover leftovers? | Headline metric |
|---|---|---|---|
| Envelope / zero-based | Yes ("To Be Budgeted" → 0) | Yes (per category) | To Be Budgeted |
| Safe-to-spend | No | n/a | Safe to spend = income − committed − goal contributions − spent |
| Flexible tracking | No | Optional | Spent vs target per category |

**AI guardrail (most important architectural rule):** **all numbers are computed deterministically in code; the LLM is used only for language, classification, and orchestration — never to invent figures.** This is also the strongest security control (the LLM can't fabricate balances) and the foundation that makes prompt injection survivable.

## Phasing Decision (DECIDED: Lean Phase 1)

**Decision (2026-06-14): Option L — Lean Phase 1.** Phase 1 ships **flexible-tracking only + single user currency** + fast manual entry. Multi-currency, the other two methods, and transfers move to **Phase 1.5**. This is the fastest path to the make-or-break week-2 retention test (~40–50% less Phase-1 surface than the full scope). The data model is kept method- and currency-*capable* from day one (cheap), so Phase 1.5 features slot in without migration pain. The brainstorm's "all-three + multi-currency from start" remains the product target, re-sequenced rather than dropped.

## Technical Approach

### Recommended Stack (confirm at kickoff)
- **Next.js (App Router) + TypeScript** — full-stack web, one language, strong AI-SDK ecosystem.
- **PostgreSQL + Prisma**, with **Postgres Row-Level Security (RLS)** or a mandatory scoped repository wrapper for tenant isolation (see Security C1).
- **Auth** — prefer **Clerk** (handles lockout/MFA/enumeration correctly) over hand-rolled credentials; if Auth.js, own the hardening (see Security C2).
- **Anthropic SDK** — `claude-haiku-4-5` for high-volume categorization; `claude-sonnet-4-6` for chat + insights; `claude-opus-4-8` reserved for hard reasoning.
- **Tailwind CSS** for fast, keyboard-first entry UI.
- **Money = integer minor units** with a per-currency exponent map (handles JPY 0-dp, BHD 3-dp). Never floats. (Resolves the architecture review's "Decimal vs minor units — pick one now.")

### Money & Currency Invariants (decided here — expensive to reverse)
1. **Storage:** integer minor units everywhere; currency→exponent map is the single source of scale.
2. **Per-transaction conversion:** store `amount` (account currency) **and** `base_amount` (user base currency) **and** `fx_rate`. `fx_rate` direction is **account_ccy → base_ccy**, scale 10 dp.
3. **Rounding:** convert and round `base_amount` to base-currency minor units **at write time**, **round half-even (banker's)**. All aggregates **sum the stored rounded `base_amount`** (never re-convert sums) so chat/report numbers always reconcile (AC scenario 5).
4. **Budgets/goals/starting_balance** are stored in **base currency**. `ACCOUNTS.starting_balance` is converted to base for `accountBalance` aggregation. *(Option F caveat: if per-account-currency budgeting is wanted, allocations must become currency-scoped — decide before any allocation history exists.)*
5. **base-currency change** requires a **historical-rate backfill** (account_ccy → new base at each transaction's date). Missing historical rate → flagged for manual entry; never silently zeroed.
6. **Manual FX rate** input is strictly validated (positive, sane bounds, correct precision); FX feed must be authenticated/HTTPS.

### Engine Derivation Semantics (decided here)
- **Carryover storage:** materialize a per-category-per-month rollover row (`category_month_state`) updated on transaction/allocation writes; recompute forward on backdated edits. (Chosen over recursive-from-month-zero for query speed; drift is contained by deterministic recompute.)
- **Carryover recompute concurrency (decided here):** the forward recompute is **idempotent** (each month's `carryover_in/activity/available` is a pure function of the prior month's `available` + that month's transactions/allocations) and runs **inside the same DB transaction** as the triggering write. A backdated edit recomputes every affected `category_month_state` row from the edited month forward to the current month for that `(user_id, category_id)`. To prevent lost updates under concurrent writes to the same category, the recompute **takes a row lock on the affected `category_month_state` rows (`SELECT … FOR UPDATE`)** (or serializes per-category via an advisory lock) so two concurrent backdated edits can't interleave. Because recompute is idempotent and transactional, a crash mid-recompute rolls back cleanly and re-running converges. A periodic reconciliation job re-derives from month-zero and compares, to catch any drift.
- **Negative overspend:** envelope **carries the negative forward** (reduces next month's To Be Budgeted); flexible tracking **resets monthly**. Rollover is therefore *per-method* + *per-category*, not a single boolean.
- **Income definition:** an inflow's budget month = its transaction month by default; a future "budget next month" flag is deferred but the model leaves room for it. Limitation documented.
- **Canonical "committed":** one shared derivation feeds all three methods so switching methods reconciles. Safe-to-spend's "committed" = the canonical committed value, **not** ad-hoc reads from different tables.
- `accountBalance` signs each transfer leg per account and uses each leg's own-currency `amount` (not `base_amount`).

### Data Model (ERD)

```mermaid
erDiagram
    USERS ||--o{ ACCOUNTS : owns
    USERS ||--o{ CATEGORIES : owns
    USERS ||--o{ TRANSACTIONS : owns
    USERS ||--o{ BUDGET_ALLOCATIONS : owns
    USERS ||--o{ CATEGORY_MONTH_STATE : owns
    USERS ||--o{ FX_RATES : uses
    USERS ||--o{ GOALS : owns
    USERS ||--o{ RECURRING_RULES : owns
    USERS ||--o{ PAYEE_CATEGORY_MAP : owns
    USERS ||--o{ AI_INSIGHTS : owns
    USERS ||--o{ AI_THREADS : owns
    AI_THREADS ||--o{ AI_MESSAGES : contains
    ACCOUNTS ||--o{ TRANSACTIONS : records
    CATEGORIES ||--o{ TRANSACTIONS : classifies
    CATEGORIES ||--o{ BUDGET_ALLOCATIONS : budgeted_in
    CATEGORIES ||--o{ CATEGORY_MONTH_STATE : tracked_in
    CATEGORIES ||--o{ RECURRING_RULES : drives
    GOALS }o--o| CATEGORIES : optionally_linked

    USERS {
        uuid id PK
        string email
        string password_hash "if not using Clerk"
        string base_currency
        enum budget_method "envelope|safe_to_spend|flexible"
        bool ai_enabled
    }
    ACCOUNTS {
        uuid id PK
        uuid user_id FK
        string name
        string type "free-text label until Phase 4"
        string currency
        bigint starting_balance_minor
        bool archived
    }
    CATEGORIES {
        uuid id PK
        uuid user_id FK
        string group "nullable string; table later if needed"
        string name
        enum kind "income|expense"
        bool is_recurring_bill "Phase 1.5+"
        bool archived
    }
    TRANSACTIONS {
        uuid id PK
        uuid user_id FK
        uuid account_id FK
        uuid category_id FK "nullable=uncategorized"
        date date
        string payee
        string memo
        bigint amount_minor "signed, account currency"
        bigint base_amount_minor "converted, base currency"
        decimal fx_rate "10dp, acct->base"
        enum type "outflow|inflow|transfer"
        uuid transfer_account_id FK "nullable"
        bool cleared "Phase 2+"
    }
    BUDGET_ALLOCATIONS {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        date month
        bigint assigned_minor "base currency"
    }
    CATEGORY_MONTH_STATE {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        date month
        bigint carryover_in_minor
        bigint activity_minor
        bigint available_minor
    }
    FX_RATES {
        uuid id PK
        string base_ccy
        string quote_ccy
        date date
        decimal rate
        enum source "feed|manual"
    }
    %% NOTE: FX_RATES is the one GLOBAL (un-scoped) table — rates are not per-user.
    %% It is intentionally exempt from RLS / the scoped-repo rule. The C1 lint rule
    %% that bans unscoped DB access must allowlist FX_RATES explicitly (read-only to
    %% users; writes only via the FX-feed/admin path). Manual user-entered rates are
    %% validated per Money Invariant 6 before insert.
    GOALS {
        uuid id PK
        uuid user_id FK
        string name
        bigint target_minor
        bigint current_minor
        date target_date
        bigint monthly_contribution_minor
        uuid linked_category_id FK "nullable"
    }
    RECURRING_RULES {
        uuid id PK
        uuid user_id FK
        string payee
        uuid category_id FK
        bigint amount_minor
        enum cadence "weekly|monthly|yearly"
        date next_due
    }
    PAYEE_CATEGORY_MAP {
        uuid id PK
        uuid user_id FK
        string payee_normalized "shared versioned normalizer"
        uuid category_id FK
        int count
    }
    AI_INSIGHTS {
        uuid id PK
        uuid user_id FK
        date period
        enum type "recap|overspend|forecast|anomaly"
        json facts "deterministic numbers"
        text narrative "LLM phrasing"
        bool dismissed
    }
    AI_THREADS { uuid id PK; uuid user_id FK; string title; timestamp created_at }
    AI_MESSAGES {
        uuid id PK
        uuid thread_id FK
        enum role "user|assistant|tool"
        text content
        json tool_calls
    }
```

### AI Layer Architecture (Phase 2)

Isolated, **gateable** `ai/` module. The gate sits at the **service boundary**: when `ai_enabled` is false, zero Anthropic calls are made and AI UI is hidden (true egress stop).

1. **Auto-categorization** (`claude-haiku-4-5`) — normalize payee → `payee_category_map` hit suggests instantly (no LLM); miss → Claude suggests **constrained to the user's existing category IDs** (reject free text). Confirm/correct → upsert map. Directly attacks entry friction.
2. **Chat assistant** (`claude-sonnet-4-6`, tool-use) — tools return computed numbers; LLM never gets a raw DB dump. **`user_id` is injected server-side, never a tool argument.** Tool args are typed/allowlisted/clamped (category validated against the user's own; date ranges clamped; row caps). Read tools and (future) write tools are separated; write/acting tools require explicit UI confirmation.
3. **Insights & advice** (`claude-sonnet-4-6`) — scheduled, **strictly single-user-scoped** job computes deterministic facts → Claude phrases recap/why/advice. Numbers never originate in the LLM.
4. **Forecast + anomaly** — deterministic projection + robust per-category stats (median + MAD/IQR over trailing months; duplicate detection suppressed against `RECURRING_RULES` and tuned per-category to avoid daily-coffee false positives); LLM explains.

**Prompt-injection boundary:** all user-derived text (payee, memo, category/goal/account names) is passed as clearly delimited **data, never instructions**, across all three LLM paths. LLM output never triggers side effects without confirmation.

## Security & Data Protection (Phase 1 requirements)

- **C1 — Structural tenant isolation:** Postgres RLS (per-request `SET app.current_user_id`) **or** a mandatory scoped repository; raw un-scoped DB access made impossible (lint rule; **`FX_RATES` is the single allowlisted global table** — read-only to users, written only via the FX-feed/admin path). `user_id` always from session. **Negative tests** that attempt cross-user access on every endpoint **and** AI tool. UUID PKs (non-enumerable) as defense-in-depth.
- **C2 — Auth hardening:** argon2id or bcrypt(cost ≥12); login rate-limit + lockout/backoff; email verification; single-use short-TTL hashed reset tokens; generic auth errors (no enumeration); secure cookies (`HttpOnly`/`Secure`/`SameSite`), idle+absolute timeout, session rotation + revocation on password change; **MFA-ready schema**. (Clerk handles most of this.)
- **H1 — Prompt injection:** untrusted-data boundary (above); read/write tool separation; no LLM-triggered side effects without confirmation; server-side arg validation/clamping.
- **H2 — Data protection:** encryption at rest + TLS/HSTS everywhere; GDPR export + right-to-erasure (full user-deletion path that the "never cascade-delete transactions" rule must not block); retention/purge policy for `AI_MESSAGES`/`AI_INSIGHTS`; audit log for login/password-change/export/deletion; breach plan.
- **H3 — PII minimization to LLM:** per-AI-path spec of exactly what is sent (e.g. categorization needs normalized payee + amount + category list, not memo/account name); verify Anthropic zero-retention/no-training terms at kickoff; disabling AI truly stops all egress.
- **H4 — AI cost/abuse:** per-user rate limits/quotas on chat + categorization; cap chat length and tool-loop depth/iterations; aggregate-spend circuit breaker.
- **M-items:** validate manual FX input; single-user-scoped AI jobs; sanitize rendered AI/markdown output + CSP, don't log full prompts (PII); banker's rounding invariant; transactional multi-row money writes (transfer legs + balance recompute) at proper isolation level.

### Implementation Phases (revised per simplicity review)

**Phase 1 — Lean Engine + Retention Test** *(Option L; if Option F is chosen, fold 1.5 in here)*
- Auth + **structural** per-user isolation (C1, C2).
- Accounts (single user `base_currency`), flat categories (income/expense).
- **Fast manual entry** (one-screen, payee autocomplete, smart defaults, keyboard-first) — spend the saved complexity budget here.
- Per-category monthly target (`assigned_minor`) + `category_month_state`.
- **One method: flexible tracking** (`spentVsTarget`) + account balances.
- Basic reports (spending by category, balances, income vs expense).
- **Week-2 retention instrumentation.**
- Mutations live in **typed, framework-agnostic service functions** (no business logic in route handlers) — cheap now, enables AI tools later.

**Phase 1.5 — Multi-currency + Methods** — per-account currency + FX subsystem (`fx_rates`, daily refresh, manual fallback) + transfers (two-leg, transactional); envelope + safe-to-spend derivations; method switch.

**Phase 2a — Auto-categorization** — the only AI capability that attacks entry friction; ship and measure retention impact first.

**Phase 2b — Chat / Insights / Forecast / Anomaly** — forecast/anomaly deferred furthest (need trailing data). Includes AI gate + rate limits.

**Phase 3 — Goals & Recurring** — savings goals + Smart Goals; recurring tracking, subscription detection, debt payoff.

**Phase 4 — Wealth & Collaboration** — net worth + manual investments; **CSV import (consider promoting earlier to cut entry friction)**; household sharing; advanced reports; account-type behaviors.

## Alternative Approaches Considered
- Three separate budget engines — rejected (duplication); single primitives + derivation chosen.
- AI-first / chat-as-primary — rejected in brainstorm (thin data).
- Bank sync — rejected (cost/fragility/region).
- RAG dump into chat — rejected for tool-use (inaccurate, leaks, scales badly).
- **Decimal columns** — rejected in favor of integer minor units (explicit scale, JPY/BHD-safe).

## System-Wide Impact

### Interaction Graph
Transaction write → recompute `category_month_state` (activity/available) + account balance → invalidate headline metrics + forecast → may retrigger anomaly + update `payee_category_map`. Backdated edits recompute forward months. `base_currency` change → historical-rate backfill + re-derive (not rewrite) `base_amount`.

### Error & Failure Propagation
FX failure → manual fallback, never blocks entry. LLM/API failure → categorization falls back to map/uncategorized; chat/insights degrade gracefully; **core budgeting unaffected** (AI is a layer, not a dependency).

### State Lifecycle Risks
Cross-currency transfer = two legs in one DB transaction (no orphan leg). Deleting a category → reassign to "Uncategorized" (DB-level constraint, never cascade-delete transactions). Deleting an account with transactions → block or archive. Backdated edits must recompute `category_month_state` forward.

### API Surface Parity (agent-native)
Every mutation goes through a typed service function (Phase 1 requirement) so read tools/report views share the **same derivation functions** (else chat ≠ report). Future write-tools reuse these with confirmation.

### Integration Test Scenarios
1. (1.5) USD+EUR accounts, one category spent in both → aggregates in base currency match.
2. (1.5) Switch envelope→safe-to-spend mid-month → headline changes, data unchanged, numbers reconcile.
3. Negative category balance carries forward (envelope) / resets (flexible) per rules.
4. (1.5) Cross-currency transfer excluded from budgets; both legs atomic.
5. Chat "how much on food last month?" == report view (shared derivation).
6. (security) Cross-user access attempt on every endpoint + AI tool returns zero rows.

## Acceptance Criteria

### Functional
- [~] **Structural** per-user isolation (RLS) DONE & tested; auth itself is a dev shim (Clerk/C2 deferred).
- [ ] Fast manual entry (< a few seconds; autocomplete, defaults, keyboard-first). *(UI deferred this run.)*
- [x] Flexible-tracking headline metric correct from shared derivations (Phase 1).
- [x] `category_month_state` carryover correct incl. negatives & backdated edits.
- [~] (1.5) Multi-currency aggregation in base currency DONE & tested (EUR→USD). Transfers + method switch still Phase 1.5.
- [ ] AI auto-categorization suggests (constrained to user categories) + learns.
- [ ] Chat answers via tool-use; numbers match report views; `user_id` from session only.
- [ ] Insights with deterministic numbers + LLM narrative; forecast + anomaly.

### Non-Functional / Security
- [x] Money as integer minor units; banker's rounding; aggregates sum stored values.
- [ ] LLM never originates a financial figure.
- [ ] C2 auth hardening (hashing, lockout, verify, reset, sessions, MFA-ready).
- [~] GDPR erasure path DONE & tested. Encryption at rest + TLS/HSTS (deploy-time) + AI retention policy deferred.
- [ ] Per-AI-path PII minimization; AI fully disableable (true egress stop); per-user AI rate limits + spend circuit breaker.
- [ ] Untrusted-text prompt boundary; read/write tool separation; no side effects without confirmation.

### Quality Gates
- [x] Engine derivations unit-tested (carryover, negatives, backdating, multi-currency). *(Transfers = Phase 1.5.)*
- [~] Integration tests: scenarios 3, 5, 6 (carryover, report==budget, cross-user denial) + GDPR + FX DONE on Docker Postgres. Scenarios 1/2/4 are Phase 1.5.
- [ ] AI tool argument validation/clamping tested; output sanitization + CSP.

## Success Metrics
- **Week-2 retention** (still entering transactions) — make-or-break.
- ≥1 acted-on AI insight/answer per active user per week.
- Auto-categorization first-pass acceptance (target ~90%+ as the map fills).

## Dependencies & Risks
- **Entry friction (top risk)** → fast-entry UX is the Phase-1 priority; lean phasing tests it sooner; CSV import could move earlier.
- Anthropic cost → cheap model + map cache + rate limits + circuit breaker.
- Multi-currency correctness → minor units + banker's rounding + stored base_amount + rigorous tests.
- Carryover correctness → materialized `category_month_state` + forward recompute.
- Security → structural isolation + auth hardening are Phase-1 gates, not later add-ons.

## Future Considerations
Receipt/SMS/email capture; household sharing; optional bank sync if demand proves it; AI that *acts* via confirmed write-tools (read/write separation designed in now).

## Documentation Plan
- README + architecture doc (engine + AI guardrail + isolation model).
- ERD + derivation-function + money/currency-invariant reference.
- `docs/solutions/` entries for (a) multi-currency aggregation/rounding and (b) carryover/backdating recompute (anticipated gotcha sources).

## Sources & References

### Origin
- **Brainstorm:** [docs/brainstorms/2026-06-14-arcitoolsbudgeting-features-brainstorm.md](../brainstorms/2026-06-14-arcitoolsbudgeting-features-brainstorm.md) — carried forward: Strategy A, hybrid 3-method single model, manual-entry-first/no-sync, AI v1 (all four), web/multi-currency/auth-from-start, monetization deferred, manual-entry-friction risk.

### Technical Review (2026-06-14)
- architecture-strategist: carryover/income/committed semantics, FX precision, minor-units, fx_rates in ERD, service-layer parity, thread_id.
- code-simplicity-reviewer: lean Phase 1, single-method/single-currency MVP, defer goals/recurring/transfers, split Phase 2a/2b.
- security-sentinel: structural isolation (C1), auth hardening (C2), prompt-injection boundary (H1), data protection/GDPR (H2), PII minimization (H3), AI abuse limits (H4).

### Related Work
- Repo: https://github.com/josepharcillas/arcitoolsbudgeting
