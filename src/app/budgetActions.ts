"use server";

import { revalidatePath } from "next/cache";
import { setBudgetTarget } from "@/server/app.js";

/**
 * Set a category's monthly budget target. Raw form action (no useActionState):
 * the budget grid saves a row on blur, and on success the page revalidates so
 * spent/remaining recompute. Invalid input is ignored rather than throwing an
 * error page — the revalidate simply restores the prior value.
 */
export async function setBudgetTargetAction(formData: FormData): Promise<void> {
  const categoryId = String(formData.get("categoryId") ?? "");
  const month = String(formData.get("month") ?? "");
  const amount = String(formData.get("amount") ?? "").trim();
  if (!categoryId || !month) return;

  try {
    await setBudgetTarget({ categoryId, month, amountMajor: amount || "0" });
  } catch {
    return; // bad amount (e.g. non-numeric / negative) → no-op
  }

  revalidatePath("/budget");
  revalidatePath("/");
}
