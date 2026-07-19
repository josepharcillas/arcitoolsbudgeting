/**
 * Shared state shape for the budget-target action + row. Kept out of the
 * "use server" action module (which may export only async functions).
 */
export interface SetTargetState {
  /** null before any submit; set after each attempt so the row can give feedback. */
  ok: boolean | null;
  error?: string;
  /** bumped on each successful save. */
  savedAt?: number;
}

export const initialSetTargetState: SetTargetState = { ok: null };
