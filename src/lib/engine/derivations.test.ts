import { describe, it, expect } from "vitest";
import {
  deriveCategoryMonthStates,
  flexibleCategoryView,
  deriveAccountBalance,
  monthlySummary,
  safeToSpend,
  monthKeyOf,
} from "./derivations.js";
import type { CategoryMonthInput, SummaryTxn } from "./types.js";

const months = (xs: Array<[string, bigint, bigint]>): CategoryMonthInput[] =>
  xs.map(([month, assignedMinor, activityMinor]) => ({ month, assignedMinor, activityMinor }));

describe("deriveCategoryMonthStates — carryover per method (scenario 3)", () => {
  const series = months([
    ["2026-01", 50_000n, -30_000n], // assigned 500, spent 300 -> available 200
    ["2026-02", 50_000n, -70_000n], // assigned 500, spent 700 -> overspent
    ["2026-03", 50_000n, -10_000n],
  ]);

  it("flexible resets monthly (no carryover)", () => {
    const s = deriveCategoryMonthStates("flexible", series);
    expect(s.map((x) => x.carryoverInMinor)).toEqual([0n, 0n, 0n]);
    expect(s[0]!.availableMinor).toBe(20_000n); // 500 - 300
    expect(s[1]!.availableMinor).toBe(-20_000n); // 500 - 700 (overspent, but does NOT carry)
    expect(s[2]!.availableMinor).toBe(40_000n); // independent of Feb overspend
  });

  it("envelope carries available forward, including the negative", () => {
    const s = deriveCategoryMonthStates("envelope", series);
    // Jan available = 200
    expect(s[0]!.availableMinor).toBe(20_000n);
    // Feb carryover_in = 200; available = 200 + 500 - 700 = 0
    expect(s[1]!.carryoverInMinor).toBe(20_000n);
    expect(s[1]!.availableMinor).toBe(0n);
    // Mar carryover_in = 0; available = 0 + 500 - 100 = 400
    expect(s[2]!.carryoverInMinor).toBe(0n);
    expect(s[2]!.availableMinor).toBe(40_000n);
  });

  it("envelope propagates a true negative carry", () => {
    const s = deriveCategoryMonthStates(
      "envelope",
      months([
        ["2026-01", 10_000n, -30_000n], // available -200
        ["2026-02", 10_000n, 0n], // carry -200 + 100 = -100
      ]),
    );
    expect(s[0]!.availableMinor).toBe(-20_000n);
    expect(s[1]!.carryoverInMinor).toBe(-20_000n);
    expect(s[1]!.availableMinor).toBe(-10_000n);
  });
});

describe("deriveCategoryMonthStates — idempotent + order-independent (backdated edits)", () => {
  it("sorts inputs so out-of-order (backdated) months derive correctly", () => {
    const ordered = deriveCategoryMonthStates("envelope", months([
      ["2026-01", 10_000n, -5_000n],
      ["2026-02", 10_000n, -5_000n],
    ]));
    const shuffled = deriveCategoryMonthStates("envelope", months([
      ["2026-02", 10_000n, -5_000n],
      ["2026-01", 10_000n, -5_000n],
    ]));
    expect(shuffled).toEqual(ordered);
  });

  it("re-running on the same inputs converges (crash-safe recompute)", () => {
    const input = months([["2026-01", 10_000n, -5_000n], ["2026-02", 10_000n, -5_000n]]);
    expect(deriveCategoryMonthStates("envelope", input)).toEqual(
      deriveCategoryMonthStates("envelope", input),
    );
  });
});

describe("flexibleCategoryView", () => {
  it("computes spent / remaining / overspent", () => {
    const [s] = deriveCategoryMonthStates("flexible", months([["2026-01", 50_000n, -30_000n]]));
    const v = flexibleCategoryView(s!);
    expect(v.targetMinor).toBe(50_000n);
    expect(v.spentMinor).toBe(30_000n);
    expect(v.remainingMinor).toBe(20_000n);
    expect(v.overspent).toBe(false);
  });
  it("flags overspend", () => {
    const [s] = deriveCategoryMonthStates("flexible", months([["2026-01", 50_000n, -70_000n]]));
    const v = flexibleCategoryView(s!);
    expect(v.spentMinor).toBe(70_000n);
    expect(v.remainingMinor).toBe(-20_000n);
    expect(v.overspent).toBe(true);
  });
  it("net inflow (refund) shows negative spent", () => {
    const [s] = deriveCategoryMonthStates("flexible", months([["2026-01", 0n, 5_000n]]));
    const v = flexibleCategoryView(s!);
    expect(v.spentMinor).toBe(-5_000n);
  });
});

describe("deriveAccountBalance (own-currency legs)", () => {
  it("starting balance + signed legs", () => {
    expect(
      deriveAccountBalance(100_000n, [
        { amountMinor: -2_000n },
        { amountMinor: -3_000n },
        { amountMinor: 50_000n },
      ]),
    ).toBe(145_000n);
  });
  it("empty legs returns starting balance", () => {
    expect(deriveAccountBalance(100_000n, [])).toBe(100_000n);
  });
});

describe("monthlySummary (transfers excluded — scenario 4)", () => {
  const txns: SummaryTxn[] = [
    { month: "2026-01", kind: "inflow", baseAmountMinor: 300_000n, categoryId: "salary" },
    { month: "2026-01", kind: "outflow", baseAmountMinor: -30_000n, categoryId: "food" },
    { month: "2026-01", kind: "outflow", baseAmountMinor: -12_000n, categoryId: "food" },
    { month: "2026-01", kind: "outflow", baseAmountMinor: -8_000n, categoryId: null },
    { month: "2026-01", kind: "transfer", baseAmountMinor: -100_000n, categoryId: null },
    { month: "2026-02", kind: "outflow", baseAmountMinor: -9_999n, categoryId: "food" },
  ];

  it("income/expense/net exclude transfers and other months", () => {
    const s = monthlySummary("2026-01", txns);
    expect(s.incomeMinor).toBe(300_000n);
    expect(s.expenseMinor).toBe(50_000n); // 300 + 120 + 80
    expect(s.netMinor).toBe(250_000n);
  });

  it("groups spending by category incl. uncategorized", () => {
    const s = monthlySummary("2026-01", txns);
    expect(s.spendingByCategory.get("food")).toBe(42_000n);
    expect(s.spendingByCategory.get(null)).toBe(8_000n);
    expect(s.spendingByCategory.has("salary")).toBe(false); // income not spend
  });
});

describe("safeToSpend (canonical committed)", () => {
  it("income − committed − goals − spent", () => {
    expect(
      safeToSpend({
        incomeMinor: 500_000n,
        committedMinor: 200_000n,
        goalContributionsMinor: 50_000n,
        spentMinor: 100_000n,
      }),
    ).toBe(150_000n);
  });
});

describe("monthKeyOf", () => {
  it("extracts YYYY-MM from ISO strings and Dates", () => {
    expect(monthKeyOf("2026-06-17")).toBe("2026-06");
    expect(monthKeyOf(new Date(Date.UTC(2026, 0, 5)))).toBe("2026-01");
  });
  it("rejects garbage", () => {
    expect(() => monthKeyOf("nope")).toThrow();
  });
});
