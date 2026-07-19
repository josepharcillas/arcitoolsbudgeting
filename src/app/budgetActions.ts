"use server";

import { revalidatePath } from "next/cache";
import { setBudgetTarget } from "@/server/app.js";
import type { SetTargetState } from "./budgetFormState.js";

/**
 * Set a category's monthly budget target. Shaped for `useActionState` so the row
 * can show saved/error feedback and keep the typed value on rejection.
 *
 * Per the review board: never silently swallow. Invalid input returns a visible
 * validation message; an UNEXPECTED (infra) failure is logged and surfaced as a
 * generic error — a failed save must never look like success on a money app.
 */
export async function setBudgetTargetAction(
  _prev: SetTargetState,
  formData: FormData,
): Promise<SetTargetState> {
  const categoryId = String(formData.get("categoryId") ?? "");
  const month = String(formData.get("month") ?? "");
  const amount = String(formData.get("amount") ?? "").trim();

  if (!categoryId || !month) return { ok: false, error: "Missing category or month." };

  // Empty clears the target to 0. Otherwise require a plain non-negative decimal
  // (rejects "-50", "1,000", "abc" with a clear message rather than a silent revert).
  const normalized = amount === "" ? "0" : amount;
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return { ok: false, error: "Enter a non-negative amount (e.g. 300 or 300.00)." };
  }

  try {
    await setBudgetTarget({ categoryId, month, amountMajor: normalized });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    // Known validation failures (e.g. too many decimals for the currency).
    if (/dp|precision|Invalid amount|positive|nonnegative/i.test(msg)) {
      return { ok: false, error: "Amount isn’t valid for this currency." };
    }
    // Unexpected/infra failure — log it; do NOT present as success.
    console.error("[setBudgetTargetAction] unexpected failure", e);
    return { ok: false, error: "Couldn’t save — please try again." };
  }

  revalidatePath("/budget");
  revalidatePath("/");
  return { ok: true, savedAt: Date.now() };
}
