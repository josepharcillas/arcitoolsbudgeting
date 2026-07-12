"use server";

import { revalidatePath } from "next/cache";
import { addTransaction } from "@/server/app.js";
import type { AddTxnState } from "./txnFormState.js";

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

/**
 * Server action for the manual-entry form. Shaped for `useActionState`
 * (prevState, formData) so validation errors round-trip to the UI instead of
 * throwing an error page — fast entry means never losing the user's keystrokes.
 */
export async function addTransactionAction(
  _prev: AddTxnState,
  formData: FormData,
): Promise<AddTxnState> {
  const accountId = str(formData, "accountId");
  const payee = str(formData, "payee");
  const amount = str(formData, "amount");
  const date = str(formData, "date");
  const categoryId = str(formData, "categoryId");
  const type = str(formData, "type") === "inflow" ? "inflow" : "outflow";
  const memo = str(formData, "memo");

  if (!accountId) return { ok: false, error: "Pick an account." };
  if (!payee) return { ok: false, error: "Payee is required." };
  if (!amount) return { ok: false, error: "Amount is required." };
  if (!date) return { ok: false, error: "Date is required." };

  try {
    await addTransaction({
      accountId,
      categoryId: categoryId || null,
      date,
      payee,
      memo: memo || undefined,
      amountMajor: amount,
      type,
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not add transaction." };
  }

  revalidatePath("/");
  return { ok: true, submittedAt: Date.now() };
}
