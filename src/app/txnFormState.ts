/**
 * Shared state shape for the manual-entry action + form.
 *
 * Kept OUT of `actions.ts` because a `"use server"` module may only export async
 * functions — a plain object/const export there is a build error. Both the action
 * and the client form import this instead.
 */
export interface AddTxnState {
  /** Null before any submit; set after each attempt so the form can react. */
  ok: boolean | null;
  error?: string;
  /** Bumped on every successful write so the client can reset + refocus. */
  submittedAt?: number;
}

export const initialAddTxnState: AddTxnState = { ok: null };
