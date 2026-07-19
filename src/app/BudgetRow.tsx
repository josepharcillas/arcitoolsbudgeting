"use client";

import { useActionState, useRef, useState } from "react";
import { setBudgetTargetAction } from "./budgetActions.js";
import { initialSetTargetState } from "./budgetFormState.js";
import type { BudgetRowData } from "./BudgetTargets.js";

/**
 * One budget-target row. Controlled input so the typed value survives a rejected
 * save (no silent revert), with per-row saved/error feedback via useActionState.
 * Saves on blur only when the value changed since the last known-saved baseline.
 */
export function BudgetRow({ row, month }: { row: BudgetRowData; month: string }) {
  const [state, formAction, pending] = useActionState(setBudgetTargetAction, initialSetTargetState);
  const [value, setValue] = useState(row.targetMajor);
  // Baseline = last value we know is persisted. Starts at the server value; a
  // successful save promotes the current input to the new baseline.
  const savedBaseline = useRef(row.targetMajor);
  if (state.ok && state.savedAt) savedBaseline.current = value;

  const submitIfChanged = (form: HTMLFormElement | null) => {
    if (form && value !== savedBaseline.current) form.requestSubmit();
  };

  const remainingIsAlarming = row.hasTarget && row.overspent;

  return (
    <tr>
      <td className="px-4 py-2 text-neutral-900">{row.name}</td>
      <td className="px-4 py-2">
        <form action={formAction} className="flex items-center gap-2">
          <input type="hidden" name="categoryId" value={row.categoryId} />
          <input type="hidden" name="month" value={month} />
          <input
            name="amount"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={(e) => submitIfChanged(e.currentTarget.form)}
            placeholder="0.00"
            aria-label={`Target for ${row.name}`}
            aria-invalid={state.ok === false || undefined}
            className="w-28 rounded-md border border-neutral-300 bg-white px-2 py-1 font-mono text-sm tabular-nums outline-none focus:border-neutral-900 aria-[invalid=true]:border-red-500"
          />
          <span aria-live="polite" className="min-w-[3.5rem] text-xs">
            {pending ? (
              <span className="text-neutral-400">saving…</span>
            ) : state.ok && state.savedAt ? (
              <span className="text-emerald-600">Saved ✓</span>
            ) : null}
          </span>
        </form>
        {state.ok === false && state.error && (
          <p role="alert" className="mt-1 text-xs text-red-600">
            {state.error}
          </p>
        )}
      </td>
      <td className="px-4 py-2 text-right font-mono tabular-nums text-neutral-700">
        {row.spentDisplay}
      </td>
      <td
        className={`px-4 py-2 text-right font-mono tabular-nums ${
          remainingIsAlarming ? "text-red-600" : "text-neutral-500"
        }`}
      >
        {row.hasTarget ? row.remainingDisplay : "—"}
      </td>
    </tr>
  );
}
