import type { Tx } from "../db.js";
import { deriveAccountBalance, monthlySummary } from "@/lib/engine/derivations.js";
import type { SummaryTxn } from "@/lib/engine/types.js";
import { dateToMonthKey } from "./month.js";

/** Account balances in each account's OWN currency (Engine semantics). */
export async function accountBalances(tx: Tx) {
  const accounts = await tx.account.findMany({ where: { archived: false } });
  const result: Array<{ accountId: string; name: string; currency: string; balanceMinor: bigint }> =
    [];
  for (const a of accounts) {
    const legs = await tx.transaction.findMany({
      where: { accountId: a.id },
      select: { amountMinor: true },
    });
    result.push({
      accountId: a.id,
      name: a.name,
      currency: a.currency,
      balanceMinor: deriveAccountBalance(
        a.startingBalanceMinor,
        legs.map((l) => ({ amountMinor: l.amountMinor })),
      ),
    });
  }
  return result;
}

/**
 * Monthly income/expense/spend-by-category summary. Uses the SAME engine
 * derivation as everything else, so a future AI "how much on X last month?"
 * answer == this report (integration scenario 5).
 */
export async function monthlyReport(tx: Tx, monthKey: string) {
  const start = new Date(`${monthKey}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const rows = await tx.transaction.findMany({
    where: { date: { gte: start, lt: end } },
    select: { date: true, type: true, baseAmountMinor: true, categoryId: true },
  });
  const summaryTxns: SummaryTxn[] = rows.map((r) => ({
    month: dateToMonthKey(r.date),
    kind: r.type,
    baseAmountMinor: r.baseAmountMinor,
    categoryId: r.categoryId,
  }));
  return monthlySummary(monthKey, summaryTxns);
}
