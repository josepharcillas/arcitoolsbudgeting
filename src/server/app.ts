/**
 * App-facing data layer.
 *
 * The UI (server components + server actions) talks ONLY to this module — never
 * to the services or Prisma directly. Every function derives the acting user
 * from the session via `getCurrentUserId()` and runs inside `withUser`, so RLS
 * scopes every read/write to that user (C1). No business logic lives here: it
 * just binds "the current user" to the existing, tested service functions.
 */
import { withUser } from "./db.js";
import { getCurrentUserId } from "./auth.js";
import { listAccounts } from "./services/accounts.js";
import { listCategories } from "./services/categories.js";
import { createTransaction, listTransactions } from "./services/transactions.js";
import { accountBalances } from "./services/reports.js";
import { parseMajorToMinor } from "@/lib/money/money.js";

export function getAccounts() {
  return withUser(getCurrentUserId(), (tx) => listAccounts(tx));
}

export function getCategories() {
  return withUser(getCurrentUserId(), (tx) => listCategories(tx));
}

export function getTransactions(month?: string) {
  return withUser(getCurrentUserId(), (tx) =>
    listTransactions(tx, month ? { month } : undefined),
  );
}

export function getBalances() {
  return withUser(getCurrentUserId(), (tx) => accountBalances(tx));
}

export interface AddTransactionInput {
  accountId: string;
  categoryId?: string | null;
  date: string; // YYYY-MM-DD
  payee: string;
  memo?: string;
  /** Positive magnitude in the account's own currency, major units (e.g. "12.34"). */
  amountMajor: string;
  type: "outflow" | "inflow";
  /** acct→base FX string; only needed when the account ccy ≠ base ccy. */
  fxRate?: string;
}

/**
 * Add a transaction from UI input. The amount arrives in MAJOR units (what the
 * user typed); we resolve the account's currency server-side (never trusting the
 * client for scale) and parse to minor units inside the same RLS transaction that
 * writes the row, so currency authority and the write stay atomic.
 */
export function addTransaction(input: AddTransactionInput) {
  const userId = getCurrentUserId();
  return withUser(userId, async (tx) => {
    const account = await tx.account.findUnique({ where: { id: input.accountId } });
    if (!account) throw new Error("Account not found");
    const amountMinor = parseMajorToMinor(input.amountMajor, account.currency);
    return createTransaction(tx, userId, {
      accountId: input.accountId,
      categoryId: input.categoryId ?? null,
      date: input.date,
      payee: input.payee,
      memo: input.memo,
      amountMinor,
      type: input.type,
      fxRate: input.fxRate,
    });
  });
}
