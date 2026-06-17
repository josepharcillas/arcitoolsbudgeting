import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { withUser } from "../db.js";
import { freshUser, cleanupTestUsers } from "../testkit.js";
import { createAccount } from "./accounts.js";
import { createCategory } from "./categories.js";
import { createTransaction } from "./transactions.js";
import { setAllocation, flexibleBudget } from "./budget.js";
import { accountBalances, monthlyReport } from "./reports.js";

describe("reports + multi-currency (end-to-end)", () => {
  beforeEach(cleanupTestUsers);
  afterAll(cleanupTestUsers);

  it("monthly report: income/expense/net excludes other months", async () => {
    const user = await freshUser();
    await withUser(user.id, async (tx) => {
      const acct = await createAccount(tx, user.id, {
        name: "Checking", type: "checking", currency: "USD", startingBalanceMinor: 0n,
      });
      const salary = await createCategory(tx, user.id, { name: "Salary", kind: "income" });
      const food = await createCategory(tx, user.id, { name: "Food", kind: "expense" });
      await createTransaction(tx, user.id, {
        accountId: acct.id, categoryId: salary.id, date: "2026-06-01",
        payee: "Employer", amountMinor: 300_000n, type: "inflow",
      });
      await createTransaction(tx, user.id, {
        accountId: acct.id, categoryId: food.id, date: "2026-06-10",
        payee: "Grocer", amountMinor: 42_000n, type: "outflow",
      });
      await createTransaction(tx, user.id, {
        accountId: acct.id, categoryId: food.id, date: "2026-07-01",
        payee: "NextMonth", amountMinor: 9_999n, type: "outflow",
      });
    });

    const june = await withUser(user.id, (tx) => monthlyReport(tx, "2026-06"));
    expect(june.incomeMinor).toBe(300_000n);
    expect(june.expenseMinor).toBe(42_000n);
    expect(june.netMinor).toBe(258_000n);
  });

  it("scenario 5: report spend == budget-view spend (shared derivation)", async () => {
    const user = await freshUser();
    let foodId = "";
    await withUser(user.id, async (tx) => {
      const acct = await createAccount(tx, user.id, {
        name: "Checking", type: "checking", currency: "USD", startingBalanceMinor: 0n,
      });
      const food = await createCategory(tx, user.id, { name: "Food", kind: "expense" });
      foodId = food.id;
      await setAllocation(tx, user.id, { categoryId: food.id, month: "2026-06", assignedMinor: 50_000n });
      await createTransaction(tx, user.id, {
        accountId: acct.id, categoryId: food.id, date: "2026-06-05",
        payee: "A", amountMinor: 12_345n, type: "outflow",
      });
      await createTransaction(tx, user.id, {
        accountId: acct.id, categoryId: food.id, date: "2026-06-15",
        payee: "B", amountMinor: 7_655n, type: "outflow",
      });
    });

    const [report, view] = await withUser(user.id, async (tx) => [
      await monthlyReport(tx, "2026-06"),
      await flexibleBudget(tx, "2026-06"),
    ]);
    const reportFood = report.spendingByCategory.get(foodId);
    const viewFood = view.find((v) => v.categoryId === foodId)!.spentMinor;
    expect(reportFood).toBe(20_000n);
    expect(viewFood).toBe(20_000n);
    expect(reportFood).toBe(viewFood); // chat == report
  });

  it("account balance uses own-currency signed legs", async () => {
    const user = await freshUser();
    await withUser(user.id, async (tx) => {
      const acct = await createAccount(tx, user.id, {
        name: "Checking", type: "checking", currency: "USD", startingBalanceMinor: 100_000n,
      });
      await createTransaction(tx, user.id, {
        accountId: acct.id, date: "2026-06-05", payee: "Shop",
        amountMinor: 25_000n, type: "outflow",
      });
      await createTransaction(tx, user.id, {
        accountId: acct.id, date: "2026-06-06", payee: "Refund",
        amountMinor: 5_000n, type: "inflow",
      });
    });
    const balances = await withUser(user.id, (tx) => accountBalances(tx));
    expect(balances[0]!.balanceMinor).toBe(80_000n); // 1000 - 250 + 50
  });

  it("multi-currency: EUR account converts to USD base at write time", async () => {
    const user = await freshUser({ baseCurrency: "USD" });
    let acctId = "";
    await withUser(user.id, async (tx) => {
      const acct = await createAccount(tx, user.id, {
        name: "Euro", type: "checking", currency: "EUR", startingBalanceMinor: 0n,
      });
      acctId = acct.id;
      const food = await createCategory(tx, user.id, { name: "Food", kind: "expense" });
      await createTransaction(tx, user.id, {
        accountId: acct.id, categoryId: food.id, date: "2026-06-05",
        payee: "Paris Cafe", amountMinor: 10_000n, type: "outflow", fxRate: "1.10",
      });
    });

    const report = await withUser(user.id, (tx) => monthlyReport(tx, "2026-06"));
    // €100.00 outflow * 1.10 = $110.00 base → expense 11000 base minor.
    expect(report.expenseMinor).toBe(11_000n);

    // Account balance stays in EUR (own currency): −€100.00 = −10000.
    const balances = await withUser(user.id, (tx) => accountBalances(tx));
    expect(balances.find((b) => b.accountId === acctId)!.balanceMinor).toBe(-10_000n);
    expect(balances.find((b) => b.accountId === acctId)!.currency).toBe("EUR");
  });

  it("rejects a foreign-currency txn with no fxRate", async () => {
    const user = await freshUser({ baseCurrency: "USD" });
    await expect(
      withUser(user.id, async (tx) => {
        const acct = await createAccount(tx, user.id, {
          name: "Euro", type: "checking", currency: "EUR", startingBalanceMinor: 0n,
        });
        return createTransaction(tx, user.id, {
          accountId: acct.id, date: "2026-06-05", payee: "x",
          amountMinor: 100n, type: "outflow",
        });
      }),
    ).rejects.toThrow(/fxRate required/);
  });
});
