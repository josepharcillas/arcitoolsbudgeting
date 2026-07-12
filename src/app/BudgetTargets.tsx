"use client";

import { setBudgetTargetAction } from "./budgetActions.js";

export interface BudgetRow {
  categoryId: string;
  name: string;
  /** Current target in major units, "" when unset (0). */
  targetMajor: string;
  spentDisplay: string;
  remainingDisplay: string;
  overspent: boolean;
}

/**
 * Per-category monthly budget targets. Each row is its own form so targets save
 * independently; the input submits on blur (and Enter) but only when the value
 * actually changed, so tabbing through untouched rows doesn't write.
 */
export function BudgetTargets({ rows, month }: { rows: BudgetRow[]; month: string }) {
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
            <tr key={r.categoryId}>
              <td className="px-4 py-2 text-neutral-900">{r.name}</td>
              <td className="px-4 py-2">
                <form action={setBudgetTargetAction}>
                  <input type="hidden" name="categoryId" value={r.categoryId} />
                  <input type="hidden" name="month" value={month} />
                  <input
                    // Key by the saved value so a save remounts the input with the
                    // new server value. Uncontrolled inputs ignore defaultValue
                    // changes after mount, and React 19 resets the form post-action —
                    // remounting is what makes the field reflect what was saved.
                    key={r.targetMajor}
                    name="amount"
                    inputMode="decimal"
                    defaultValue={r.targetMajor}
                    placeholder="0.00"
                    aria-label={`Target for ${r.name}`}
                    onBlur={(e) => {
                      if (e.currentTarget.value !== e.currentTarget.defaultValue) {
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                    className="w-28 rounded-md border border-neutral-300 bg-white px-2 py-1 font-mono text-sm tabular-nums outline-none focus:border-neutral-900"
                  />
                </form>
              </td>
              <td className="px-4 py-2 text-right font-mono tabular-nums text-neutral-700">
                {r.spentDisplay}
              </td>
              <td
                className={`px-4 py-2 text-right font-mono tabular-nums ${
                  r.overspent ? "text-red-600" : "text-neutral-900"
                }`}
              >
                {r.remainingDisplay}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
