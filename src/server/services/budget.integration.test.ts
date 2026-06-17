import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { withUser } from "../db.js";
import { freshUser, cleanupTestUsers } from "../testkit.js";
import { createAccount } from "./accounts.js";
import { createCategory } from "./categories.js";
import { createTransaction } from "./transactions.js";
import { setAllocation, flexibleBudget } from "./budget.js";
import { monthKeyToDate } from "./month.js";

async function setup(method: "flexible" | "envelope" = "flexible") {
  const user = await freshUser({ budgetMethod: method });
  const { accountId, categoryId } = await withUser(user.id, async (tx) => {
    const acct = await createAccount(tx, user.id, {
      name: "Checking",
      type: "checking",
      currency: "USD",
      startingBalanceMinor: 0n,
    });
    const cat = await createCategory(tx, user.id, { name: "Food", kind: "expense" });
    return { accountId: acct.id, categoryId: cat.id };
  });
  return { user, accountId, categoryId };
}

describe("flexible-tracking budget engine (end-to-end)", () => {
  beforeEach(cleanupTestUsers);
  afterAll(cleanupTestUsers);

  it("assign + spend → spent vs target with carryover 0", async () => {
    const { user, accountId, categoryId } = await setup();
    await withUser(user.id, async (tx) => {
      await setAllocation(tx, user.id, { categoryId, month: "2026-06", assignedMinor: 50_000n });
      await createTransaction(tx, user.id, {
        accountId,
        categoryId,
        date: "2026-06-05",
        payee: "Grocer",
        amountMinor: 30_000n,
        type: "outflow",
      });
    });

    const view = await withUser(user.id, (tx) => flexibleBudget(tx, "2026-06"));
    expect(view).toHaveLength(1);
    expect(view[0]!.targetMinor).toBe(50_000n);
    expect(view[0]!.spentMinor).toBe(30_000n);
    expect(view[0]!.remainingMinor).toBe(20_000n);
    expect(view[0]!.overspent).toBe(false);
  });

  it("persists category_month_state correctly", async () => {
    const { user, accountId, categoryId } = await setup();
    await withUser(user.id, async (tx) => {
      await setAllocation(tx, user.id, { categoryId, month: "2026-06", assignedMinor: 50_000n });
      await createTransaction(tx, user.id, {
        accountId,
        categoryId,
        date: "2026-06-05",
        payee: "Grocer",
        amountMinor: 70_000n,
        type: "outflow",
      });
    });
    const state = await withUser(user.id, (tx) =>
      tx.categoryMonthState.findFirst({ where: { categoryId, month: monthKeyToDate("2026-06") } }),
    );
    expect(state!.carryoverInMinor).toBe(0n);
    expect(state!.activityMinor).toBe(-70_000n);
    expect(state!.availableMinor).toBe(-20_000n); // overspent
  });

  it("backdated transaction recomputes the affected month", async () => {
    const { user, accountId, categoryId } = await setup();
    await withUser(user.id, async (tx) => {
      await setAllocation(tx, user.id, { categoryId, month: "2026-06", assignedMinor: 50_000n });
      await createTransaction(tx, user.id, {
        accountId,
        categoryId,
        date: "2026-06-20",
        payee: "Late",
        amountMinor: 10_000n,
        type: "outflow",
      });
      // Backdated entry into the SAME month, added after the later-dated one.
      await createTransaction(tx, user.id, {
        accountId,
        categoryId,
        date: "2026-06-02",
        payee: "Early",
        amountMinor: 15_000n,
        type: "outflow",
      });
    });
    const view = await withUser(user.id, (tx) => flexibleBudget(tx, "2026-06"));
    expect(view[0]!.spentMinor).toBe(25_000n);
    expect(view[0]!.remainingMinor).toBe(25_000n);
  });

  it("flexible resets monthly — June overspend does not affect July", async () => {
    const { user, accountId, categoryId } = await setup("flexible");
    await withUser(user.id, async (tx) => {
      await setAllocation(tx, user.id, { categoryId, month: "2026-06", assignedMinor: 10_000n });
      await setAllocation(tx, user.id, { categoryId, month: "2026-07", assignedMinor: 10_000n });
      await createTransaction(tx, user.id, {
        accountId, categoryId, date: "2026-06-10", payee: "Splurge",
        amountMinor: 30_000n, type: "outflow",
      });
    });
    const july = await withUser(user.id, (tx) => flexibleBudget(tx, "2026-07"));
    expect(july[0]!.remainingMinor).toBe(10_000n); // unaffected by June's -200
  });

  it("envelope carries the negative forward (scenario 3)", async () => {
    const { user, accountId, categoryId } = await setup("envelope");
    await withUser(user.id, async (tx) => {
      await setAllocation(tx, user.id, { categoryId, month: "2026-06", assignedMinor: 10_000n });
      await setAllocation(tx, user.id, { categoryId, month: "2026-07", assignedMinor: 10_000n });
      await createTransaction(tx, user.id, {
        accountId, categoryId, date: "2026-06-10", payee: "Splurge",
        amountMinor: 30_000n, type: "outflow",
      });
    });
    const julyState = await withUser(user.id, (tx) =>
      tx.categoryMonthState.findFirst({ where: { categoryId, month: monthKeyToDate("2026-07") } }),
    );
    // June available = 100 - 300 = -200 → carries into July.
    expect(julyState!.carryoverInMinor).toBe(-20_000n);
    // July available = -200 + 100 + 0 = -100.
    expect(julyState!.availableMinor).toBe(-10_000n);
  });
});
