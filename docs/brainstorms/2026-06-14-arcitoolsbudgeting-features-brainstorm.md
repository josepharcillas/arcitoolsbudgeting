# Brainstorm: arcitoolsbudgeting — Feature Set & AI Differentiation

**Date:** 2026-06-14
**Status:** Captured — ready for `/ce:plan`
**Repo:** https://github.com/josepharcillas/arcitoolsbudgeting

---

## What We're Building

A **global personal-finance budgeting app** that starts with **manual transaction entry** (no bank sync), supports a **hybrid of all three major budgeting methodologies**, and differentiates on **AI-powered analysis**.

The product vision is to gather the strongest features from today's top budgeting apps (YNAB, Monarch, Copilot, PocketGuard, Rocket Money, Goodbudget, EveryDollar, Empower, Cleo, Era) and ship them as a **phased roadmap** — not a big-bang release.

**Build strategy chosen: A — Engine first, AI layered.** Build one flexible budgeting/data core, ship a clean MVP, then layer AI on top of the structured data.

---

## Why This Approach

- **No bank sync** removes the costliest, most fragile dependency (Plaid/aggregators) and works everywhere. Manual entry is fast to build and validates the core.
- **Hybrid engine** = one flexible data model (accounts, transactions, categories, periods) that can *render* envelope, safe-to-spend, and flexible-tracking views — instead of three separate systems.
- **AI as a layer** means AI reasons over clean, structured user data, so categorization, insights, chat, and forecasting are all more accurate. AI is the differentiator vs. YNAB (which has no AI).
- Phasing respects YAGNI: prove the core, then compound features.

---

## Success Criteria

A user can run their whole month from arcitoolsbudgeting: enter transactions in seconds, see their chosen budget view stay accurate, and get at least one genuinely useful AI insight or answer per week that they'd act on. Early signal of success = users keep entering transactions past week 2 (the manual-entry retention cliff).

## Key Risk & Mitigation

**Manual entry + no bank sync is the #1 churn driver for budgeting apps.** AI auto-categorization labels transactions but does *not* reduce the burden of *entering* them — that friction is the core threat to this strategy.

Mitigations to design for:
- **Fast-entry UX** as a first-class concern (one-screen add, smart defaults, recent/merchant autocomplete, keyboard-first).
- **Pull CSV / statement import earlier** (consider promoting from Phase 4) so power users can bulk-load instead of typing.
- **Optional later capture aids** — receipt photo / SMS / email parsing to turn entry into confirmation rather than typing.
- Treat week-2 retention as the metric that validates or kills the no-sync bet.

## Competitive Feature Inventory (the "all features" catalog)

| Feature | Best-in-class reference |
|---|---|
| Zero-based / envelope budgeting | YNAB, Goodbudget, EveryDollar |
| "Safe to spend" daily number | PocketGuard ("In My Pocket") |
| Flexible category tracking + dashboard | Monarch |
| Manual entry / no bank link | YNAB, Goodbudget |
| CSV / statement import | Monarch (Mint importer) |
| AI auto-categorization (per-user learning) | Copilot (~93% first-pass) |
| Conversational AI assistant (NL queries) | Cleo |
| AI spending insights + "why" + advice | Monarch, Copilot |
| Cash-flow forecasting | Era, AI FP&A tools |
| Anomaly / unusual-charge detection | AI finance trackers |
| Smart Goals (auto-suggested, self-adjusting) | Monarch (Mar 2026) |
| Savings goals + scheduled transfers | Rocket Money, Monarch |
| Recurring bill tracking & reminders | most apps |
| Subscription detection & management | Rocket Money, PocketGuard |
| Debt payoff planner | PocketGuard, EveryDollar |
| Net worth + investment tracking | Empower, Monarch |
| Shared / household budgets | Monarch, Honeydue, YNAB (5 users) |
| Reports / spending trends | Monarch, Copilot |
| Loan payoff simulator | YNAB |

---

## Key Decisions

1. **Audience:** Global personal finance; **no bank sync** required.
2. **Methodology:** **Hybrid** — support envelope/zero-based, safe-to-spend, and flexible tracking from one engine.
3. **Data input:** **Manual entry first** (CSV import as a later phase).
4. **Strategy:** **A — Engine first, AI layered.**
5. **AI v1 scope (all four selected as must-haves):**
   - Auto-categorization (learns from user corrections)
   - Chat assistant for natural-language queries
   - Spending insights & actionable advice (weekly recap + "why you overspent")
   - Forecasting + anomaly/unusual-charge alerts
6. **AI provider:** Default to latest Claude models (e.g. Opus 4.8 / Sonnet 4.6) reasoning over structured transaction data.
7. **Platform:** **Web app** (framework chosen in `/ce:plan`).
8. **Currency:** **Multi-currency** from the start (user-selectable, per-account).
9. **Auth:** **Accounts + login from the start** (cloud data; enables household sharing later).
10. **Monetization:** **Deferred** — build the product first; keep AI features architected so they *can* be gated later.

---

## Proposed Phased Roadmap

**Phase 1 — Budgeting Engine (MVP, no AI)**
- Accounts, transactions (manual entry), categories
- Flexible data model + budget periods
- Three method views: envelope, safe-to-spend, flexible tracking
- Basic reports / spending by category

**Phase 2 — AI Layer v1**
- Auto-categorization with learn-from-corrections
- Conversational assistant (NL queries over user data)
- Spending insights, weekly recap, "why" + advice
- Forecasting (month-end balance/cash flow) + anomaly alerts

**Phase 3 — Goals & Recurring**
- Savings goals + Smart Goals (AI-suggested, self-adjusting)
- Recurring bill tracking, reminders, subscription detection
- Debt payoff planner

**Phase 4 — Wealth & Collaboration**
- Net worth + (manual) investment tracking
- CSV / statement import
- Shared / household budgets
- Advanced reports & trends

---

## Resolved Questions

- *Bank sync?* → No, manual entry first.
- *Which methodology?* → Hybrid (all three).
- *AI v1 scope?* → All four capabilities.
- *Build strategy?* → A, engine first then AI layer.
- *Platform?* → Web app.
- *Currency?* → Multi-currency from the start.
- *Auth & multi-user?* → Accounts + login from Phase 1.
- *Monetization?* → Deferred; architect AI so it can be gated later.

## Open Questions

- **Web framework / specific tech stack** — to be decided in `/ce:plan`. Consider whether to share a stack/design system with sibling `~/dev/arcitools*` projects.
- **Multi-currency depth** — FX conversion & consolidated net worth across currencies, or just per-account display? (Resolve during planning.)

---

## Next Step

Run `/ce:plan` to turn Phase 1 (and the AI layer) into a concrete implementation plan.
