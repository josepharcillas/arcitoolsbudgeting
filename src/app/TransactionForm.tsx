"use client";

import { useActionState, useEffect, useRef } from "react";
import { addTransactionAction } from "./actions.js";
import { initialAddTxnState } from "./txnFormState.js";

export interface AccountOption {
  id: string;
  name: string;
  currency: string;
}
export interface CategoryOption {
  id: string;
  name: string;
  kind: "income" | "expense";
}

function today(): string {
  // Local date, not UTC — otherwise an evening entry pre-fills tomorrow for users
  // west of UTC on the app's most-repeated action.
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * Fast manual-entry form. Keyboard-first: payee autofocuses, Enter submits
 * (native form behavior), and on a successful write the form resets and returns
 * focus to payee so a user can enter a run of transactions without touching the
 * mouse — this screen is the Phase-1 retention bet, so entry friction matters.
 */
export function TransactionForm({
  accounts,
  categories,
}: {
  accounts: AccountOption[];
  categories: CategoryOption[];
}) {
  const [state, formAction, pending] = useActionState(addTransactionAction, initialAddTxnState);
  const formRef = useRef<HTMLFormElement>(null);
  const payeeRef = useRef<HTMLInputElement>(null);

  // After each successful add, clear the fields and refocus payee. On a rejected
  // submit, return focus to payee so keyboard users land back in the form (the
  // error itself is announced via role="alert").
  useEffect(() => {
    if (state.ok && state.submittedAt) {
      formRef.current?.reset();
      payeeRef.current?.focus();
    } else if (state.ok === false) {
      payeeRef.current?.focus();
    }
  }, [state.ok, state.submittedAt, state.error]);

  const inputCls =
    "w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-900";
  const labelCls = "block text-xs font-medium text-neutral-500 mb-1";

  if (accounts.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-300 p-4 text-sm text-neutral-500">
        No accounts yet — seed a demo user (<code>scripts/seed.mjs</code>) to start entering.
      </p>
    );
  }

  return (
    <form ref={formRef} action={formAction} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1">
          <label className={labelCls} htmlFor="payee">
            Payee
          </label>
          <input
            ref={payeeRef}
            id="payee"
            name="payee"
            autoFocus
            autoComplete="off"
            placeholder="e.g. Whole Foods"
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls} htmlFor="amount">
            Amount
          </label>
          <input
            id="amount"
            name="amount"
            inputMode="decimal"
            placeholder="0.00"
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls} htmlFor="type">
            Type
          </label>
          <select id="type" name="type" defaultValue="outflow" className={inputCls}>
            <option value="outflow">Outflow</option>
            <option value="inflow">Inflow</option>
          </select>
        </div>

        <div>
          <label className={labelCls} htmlFor="date">
            Date
          </label>
          <input id="date" name="date" type="date" defaultValue={today()} className={inputCls} />
        </div>

        <div>
          <label className={labelCls} htmlFor="accountId">
            Account
          </label>
          <select id="accountId" name="accountId" className={inputCls} defaultValue={accounts[0]!.id}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls} htmlFor="categoryId">
            Category
          </label>
          <select id="categoryId" name="categoryId" className={inputCls} defaultValue="">
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
        >
          {pending ? "Adding…" : "Add transaction"}
        </button>
        {state.ok === false && state.error && (
          <span role="alert" className="text-sm text-red-600">
            {state.error}
          </span>
        )}
        <span aria-live="polite">
          {state.ok && state.submittedAt && (
            <span className="text-sm text-emerald-600">Added ✓</span>
          )}
        </span>
      </div>
    </form>
  );
}
