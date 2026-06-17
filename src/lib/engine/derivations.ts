import { sumMinor } from "../money/money.js";
import type {
  AccountLeg,
  BudgetMethod,
  CategoryMonthInput,
  CategoryMonthState,
  FlexibleCategoryView,
  MonthKey,
  SummaryTxn,
} from "./types.js";

/**
 * Derive a category's per-month rollover states for ONE category, given its
 * months in any order. This is the canonical, idempotent recompute referenced
 * by the plan: each month's state is a pure function of the prior month's
 * `available` + that month's assigned/activity (Engine Derivation Semantics).
 *
 * Carryover is PER-METHOD (not a single boolean):
 *  - envelope:      carries full `available` forward (positive AND negative)
 *  - flexible:      resets monthly (carryover_in = 0)
 *  - safe_to_spend: category-level carryover n/a (its headline is global)
 *
 * Backdated edits → recompute forward: callers pass the full month series and
 * get back deterministic state, so re-running converges (crash-safe).
 */
export function deriveCategoryMonthStates(
  method: BudgetMethod,
  inputs: readonly CategoryMonthInput[],
): CategoryMonthState[] {
  const sorted = [...inputs].sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  const carries = method === "envelope";
  const states: CategoryMonthState[] = [];
  let priorAvailable = 0n;

  for (const input of sorted) {
    const carryoverInMinor = carries ? priorAvailable : 0n;
    const availableMinor = carryoverInMinor + input.assignedMinor + input.activityMinor;
    states.push({
      month: input.month,
      carryoverInMinor,
      assignedMinor: input.assignedMinor,
      activityMinor: input.activityMinor,
      availableMinor,
    });
    priorAvailable = availableMinor;
  }
  return states;
}

/**
 * Flexible-tracking headline per category/month (Phase 1 method). Resets monthly:
 * spent vs target, remaining can go negative (overspent).
 */
export function flexibleCategoryView(state: CategoryMonthState): FlexibleCategoryView {
  const spentMinor = -state.activityMinor;
  const remainingMinor = state.assignedMinor + state.activityMinor;
  return {
    month: state.month,
    targetMinor: state.assignedMinor,
    spentMinor,
    remainingMinor,
    overspent: remainingMinor < 0n,
  };
}

/**
 * Account balance = starting balance + Σ legs, each in the account's OWN currency
 * (never base_amount) — Engine Derivation Semantics. Transfer legs are already
 * signed per account by the caller.
 */
export function deriveAccountBalance(
  startingBalanceMinor: bigint,
  legs: readonly AccountLeg[],
): bigint {
  return startingBalanceMinor + sumMinor(legs.map((l) => l.amountMinor));
}

export interface MonthlySummary {
  month: MonthKey;
  /** Σ inflow base_amounts (positive). */
  incomeMinor: bigint;
  /** Σ outflow magnitudes (positive). */
  expenseMinor: bigint;
  /** income − expense. */
  netMinor: bigint;
  /** Spending grouped by category id (null = uncategorized), positive magnitudes. */
  spendingByCategory: Map<string | null, bigint>;
}

/**
 * Monthly reporting summary for one month. Transfers are EXCLUDED from income /
 * expense / category spend (they move money between the user's own accounts and
 * must not distort budgets — integration scenario 4).
 */
export function monthlySummary(month: MonthKey, txns: readonly SummaryTxn[]): MonthlySummary {
  const inMonth = txns.filter((t) => t.month === month && t.kind !== "transfer");
  let incomeMinor = 0n;
  let expenseMinor = 0n;
  const spendingByCategory = new Map<string | null, bigint>();

  for (const t of inMonth) {
    if (t.kind === "inflow") {
      incomeMinor += t.baseAmountMinor > 0n ? t.baseAmountMinor : -t.baseAmountMinor;
    } else {
      // outflow: baseAmountMinor is negative; expense is its magnitude.
      const magnitude = t.baseAmountMinor < 0n ? -t.baseAmountMinor : t.baseAmountMinor;
      expenseMinor += magnitude;
      const prev = spendingByCategory.get(t.categoryId) ?? 0n;
      spendingByCategory.set(t.categoryId, prev + magnitude);
    }
  }

  return {
    month,
    incomeMinor,
    expenseMinor,
    netMinor: incomeMinor - expenseMinor,
    spendingByCategory,
  };
}

/**
 * Canonical "committed" + safe-to-spend headline (Phase 1.5 method, included now
 * because the plan requires ONE shared derivation feeding all methods).
 *
 *   safe_to_spend = income − committed − goalContributions − spent
 *
 * where `committed` is the single canonical value (e.g. assigned-but-unspent
 * obligations) supplied by the caller — NOT ad-hoc reads from different tables.
 */
export function safeToSpend(args: {
  incomeMinor: bigint;
  committedMinor: bigint;
  goalContributionsMinor: bigint;
  spentMinor: bigint;
}): bigint {
  return args.incomeMinor - args.committedMinor - args.goalContributionsMinor - args.spentMinor;
}

/** Derive a "YYYY-MM" month key from an ISO date ("YYYY-MM-DD" or Date). */
export function monthKeyOf(date: string | Date): MonthKey {
  if (typeof date === "string") {
    const m = /^(\d{4})-(\d{2})/.exec(date);
    if (!m) throw new Error(`Invalid date for monthKey: ${date}`);
    return `${m[1]}-${m[2]}`;
  }
  const y = date.getUTCFullYear();
  const mo = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${mo}`;
}
