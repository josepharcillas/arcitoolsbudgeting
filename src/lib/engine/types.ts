/**
 * Engine domain types. Deliberately DB-agnostic (plain values, no Prisma) so the
 * same derivation functions power reports AND future AI read-tools — guaranteeing
 * chat numbers == report numbers (integration scenario 5 / agent-native parity).
 *
 * All money is base-currency integer minor units (bigint) unless noted.
 */

export type BudgetMethod = "envelope" | "safe_to_spend" | "flexible";

/** A month key in "YYYY-MM" form (the budget period granularity). */
export type MonthKey = string;

/** Per-category, per-month raw inputs (before carryover derivation). */
export interface CategoryMonthInput {
  month: MonthKey;
  /** Budget allocation for this category/month, base ccy (>= 0 typically). */
  assignedMinor: bigint;
  /**
   * Net signed sum of transaction base_amounts in this category this month.
   * Outflows are negative, inflows positive. Spending makes activity negative.
   */
  activityMinor: bigint;
}

/** Derived rollover state for one category in one month (mirrors CATEGORY_MONTH_STATE). */
export interface CategoryMonthState {
  month: MonthKey;
  carryoverInMinor: bigint;
  assignedMinor: bigint;
  activityMinor: bigint;
  /** carryover_in + assigned + activity. */
  availableMinor: bigint;
}

/** Flexible-tracking headline per category/month (Phase 1 method). */
export interface FlexibleCategoryView {
  month: MonthKey;
  targetMinor: bigint;
  /** Net spend = −activity (positive = net outflow, negative = net inflow). */
  spentMinor: bigint;
  /** target − spent (= available when no carryover). Negative = overspent. */
  remainingMinor: bigint;
  overspent: boolean;
}

/** A single account-affecting transaction leg, in the ACCOUNT's own currency. */
export interface AccountLeg {
  /** Signed minor units in the account's own currency (Engine semantics). */
  amountMinor: bigint;
}

export type TxnKind = "outflow" | "inflow" | "transfer";

/** Minimal transaction shape the monthly summary needs (base-currency amounts). */
export interface SummaryTxn {
  month: MonthKey;
  kind: TxnKind;
  /** Signed base-currency minor units. */
  baseAmountMinor: bigint;
  /** null = uncategorized. */
  categoryId: string | null;
}
