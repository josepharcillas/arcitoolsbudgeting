import { z } from "zod";
import type { Tx } from "../db.js";
import { isSupportedCurrency } from "@/lib/money/currencies.js";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  type: z.string().min(1).max(60),
  currency: z.string().refine(isSupportedCurrency, "unsupported currency"),
  startingBalanceMinor: z.bigint().default(0n),
});

export async function createAccount(tx: Tx, userId: string, input: z.input<typeof createSchema>) {
  const data = createSchema.parse(input);
  // RLS WITH CHECK requires user_id == session user; we set it explicitly.
  return tx.account.create({ data: { ...data, userId } });
}

export async function listAccounts(tx: Tx) {
  return tx.account.findMany({ where: { archived: false }, orderBy: { createdAt: "asc" } });
}

export async function archiveAccount(tx: Tx, accountId: string) {
  // RLS scopes this to the current user; a cross-user id matches zero rows.
  return tx.account.updateMany({ where: { id: accountId }, data: { archived: true } });
}
