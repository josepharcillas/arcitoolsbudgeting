import { BudgetRow } from "./BudgetRow.js";

export interface BudgetRowData {
  categoryId: string;
  name: string;
  /** Current target in major units, "" when unset (0). */
  targetMajor: string;
  /** Whether a target is actually set (target > 0) — drives neutral vs alarm display. */
  hasTarget: boolean;
  spentDisplay: string;
  remainingDisplay: string;
  overspent: boolean;
}

/**
 * Per-category monthly budget targets. Each row (BudgetRow) is its own form and
 * saves independently with its own feedback; this component is just the table shell.
 */
export function BudgetTargets({ rows, month }: { rows: BudgetRowData[]; month: string }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-300 p-4 text-sm text-neutral-500">
        No expense categories yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-neutral-100 text-left text-xs text-neutral-500">
            <th className="px-4 py-2 font-medium">Category</th>
            <th className="px-4 py-2 font-medium">Target</th>
            <th className="px-4 py-2 text-right font-medium">Spent</th>
            <th className="px-4 py-2 text-right font-medium">Remaining</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {rows.map((r) => (
            <BudgetRow key={r.categoryId} row={r} month={month} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
