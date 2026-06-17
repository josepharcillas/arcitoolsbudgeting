import { z } from "zod";
import type { Tx } from "../db.js";
import { deriveCategoryMonthStates, flexibleCategoryView } from "@/lib/engine/derivations.js";
import type { BudgetMethod, CategoryMonthInput, FlexibleCategoryView } from "@/lib/engine/types.js";
import { monthKeyToDate, dateToMonthKey } from "./month.js";

const setAllocationSchema = z.object({
  categoryId: z.string().uuid(),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  assignedMinor: z.bigint().nonnegative(),
});

/**
 * Set (upsert) a category's monthly budget allocation, then recompute that
 * category's month states forward. The whole thing runs inside the caller's
 * `withUser` transaction, so allocation + recompute commit atomically.
 */
export async function setAllocation(
  tx: Tx,
  userId: string,
  input: z.input<typeof setAllocationSchema>,
) {
  const { categoryId, month, assignedMinor } = setAllocationSchema.parse(input);
  const monthDate = monthKeyToDate(month);
  await tx.budgetAllocation.upsert({
    where: { categoryId_month: { categoryId, month: monthDate } },
    create: { userId, categoryId, month: monthDate, assignedMinor },
    update: { assignedMinor },
  });
  await recomputeCategory(tx, userId, categoryId);
}

/**
 * Canonical, idempotent recompute of CATEGORY_MONTH_STATE for one category.
 * - Takes a FOR UPDATE row lock so concurrent backdated edits to the same
 *   category serialize (no lost updates) — per the plan's concurrency rule.
 * - Recomputes EVERY month with data from earliest to latest (forward), so
 *   backdated edits propagate and re-running converges (crash-safe).
 */
export async function recomputeCategory(tx: Tx, userId: string, categoryId: string): Promise<void> {
  // Serialize concurrent recomputes for this category.
  await tx.$executeRaw`SELECT id FROM category_month_state WHERE category_id = ${categoryId}::uuid FOR UPDATE`;

  const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
  const method = user.budgetMethod as BudgetMethod;

  const allocations = await tx.budgetAllocation.findMany({ where: { categoryId } });
  const txns = await tx.transaction.findMany({
    where: { categoryId, type: { not: "transfer" } },
    select: { date: true, baseAmountMinor: true },
  });

  // Aggregate per month: assigned (allocation) + activity (signed Σ base_amount).
  const assignedByMonth = new Map<string, bigint>();
  for (const a of allocations) assignedByMonth.set(dateToMonthKey(a.month), a.assignedMinor);

  const activityByMonth = new Map<string, bigint>();
  for (const t of txns) {
    const k = dateToMonthKey(t.date);
    activityByMonth.set(k, (activityByMonth.get(k) ?? 0n) + t.baseAmountMinor);
  }

  const monthKeys = new Set<string>([...assignedByMonth.keys(), ...activityByMonth.keys()]);
  const inputs: CategoryMonthInput[] = [...monthKeys].map((month) => ({
    month,
    assignedMinor: assignedByMonth.get(month) ?? 0n,
    activityMinor: activityByMonth.get(month) ?? 0n,
  }));

  const states = deriveCategoryMonthStates(method, inputs);

  // Upsert derived rows; delete any stale state rows no longer backed by data.
  for (const s of states) {
    const monthDate = monthKeyToDate(s.month);
    await tx.categoryMonthState.upsert({
      where: { categoryId_month: { categoryId, month: monthDate } },
      create: {
        userId,
        categoryId,
        month: monthDate,
        carryoverInMinor: s.carryoverInMinor,
        activityMinor: s.activityMinor,
        availableMinor: s.availableMinor,
      },
      update: {
        carryoverInMinor: s.carryoverInMinor,
        activityMinor: s.activityMinor,
        availableMinor: s.availableMinor,
      },
    });
  }

  const liveMonths = new Set(states.map((s) => s.month));
  const existing = await tx.categoryMonthState.findMany({ where: { categoryId } });
  for (const row of existing) {
    if (!liveMonths.has(dateToMonthKey(row.month))) {
      await tx.categoryMonthState.delete({ where: { id: row.id } });
    }
  }
}

/** Flexible-tracking budget view (Phase 1 headline) for one month. */
export async function flexibleBudget(
  tx: Tx,
  monthKey: string,
): Promise<Array<FlexibleCategoryView & { categoryId: string; categoryName: string }>> {
  const monthDate = monthKeyToDate(monthKey);
  const states = await tx.categoryMonthState.findMany({
    where: { month: monthDate },
    include: { category: true },
  });
  return states.map((s) => {
    // assigned isn't stored on the state row (ERD); reconstruct it exactly:
    // available = carryover + assigned + activity  ⇒  assigned = available − carryover − activity
    const assignedMinor = s.availableMinor - s.carryoverInMinor - s.activityMinor;
    return {
      categoryId: s.categoryId,
      categoryName: s.category.name,
      ...flexibleCategoryView({
        month: monthKey,
        carryoverInMinor: s.carryoverInMinor,
        assignedMinor,
        activityMinor: s.activityMinor,
        availableMinor: s.availableMinor,
      }),
    };
  });
}
