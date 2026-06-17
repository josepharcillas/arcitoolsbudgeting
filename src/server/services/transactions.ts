import { z } from "zod";
import type { Tx } from "../db.js";
import { convert } from "@/lib/money/money.js";
import { dateToMonthKey } from "./month.js";
import { recomputeCategory } from "./budget.js";

const createSchema = z.object({
  accountId: z.string().uuid(),
  categoryId: z.string().uuid().nullish(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payee: z.string().min(1).max(200),
  memo: z.string().max(500).optional(),
  /** Positive magnitude in the account's own currency minor units. */
  amountMinor: z.bigint().positive(),
  type: z.enum(["outflow", "inflow"]), // transfers are Phase 1.5
  /** acct→base FX rate string (≤10dp). Required when account ccy ≠ base ccy. */
  fxRate: z.string().optional(),
});

/**
 * Create a transaction. Money flow per the invariants:
 *  - sign the stored amount from `type` (outflow negative, inflow positive),
 *  - convert to base currency at write time (banker's rounding) and store
 *    amount_minor (own ccy) + base_amount_minor (base) + fx_rate,
 *  - recompute the affected category's month states.
 *
 * Runs inside the caller's withUser tx, so the write + recompute are atomic and
 * RLS-scoped. A cross-user accountId is invisible → throws (default deny).
 */
export async function createTransaction(
  tx: Tx,
  userId: string,
  input: z.input<typeof createSchema>,
) {
  const data = createSchema.parse(input);

  const account = await tx.account.findUnique({ where: { id: data.accountId } });
  if (!account) throw new Error("Account not found");
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });

  const signedAmount = data.type === "outflow" ? -data.amountMinor : data.amountMinor;

  const sameCcy = account.currency === user.baseCurrency;
  const fxRate = data.fxRate ?? (sameCcy ? "1" : undefined);
  if (!fxRate) {
    throw new Error(
      `fxRate required: account currency ${account.currency} ≠ base ${user.baseCurrency}`,
    );
  }
  const baseAmountMinor = convert({
    amountMinor: signedAmount,
    fromCurrency: account.currency,
    toCurrency: user.baseCurrency,
    fxRate,
  });

  const created = await tx.transaction.create({
    data: {
      userId,
      accountId: data.accountId,
      categoryId: data.categoryId ?? null,
      date: new Date(`${data.date}T00:00:00.000Z`),
      payee: data.payee,
      memo: data.memo ?? null,
      amountMinor: signedAmount,
      baseAmountMinor,
      fxRate,
      type: data.type,
    },
  });

  if (created.categoryId) {
    await recomputeCategory(tx, userId, created.categoryId);
  }
  return created;
}

export async function listTransactions(tx: Tx, opts?: { month?: string }) {
  let where: { date?: { gte: Date; lt: Date } } = {};
  if (opts?.month) {
    const start = new Date(`${opts.month}-01T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    where = { date: { gte: start, lt: end } };
  }
  return tx.transaction.findMany({ where, orderBy: { date: "desc" } });
}

export { dateToMonthKey };
