/**
 * Auth boundary (DEV SHIM for Phase 1).
 *
 * The whole app derives the acting user from the SESSION here — never from a
 * request body, query param, or (later) an AI tool argument. Wiring real Clerk
 * is deferred (needs keys); this shim keeps the contract identical so swapping
 * in Clerk is a one-file change.
 */

let devUserId: string | null = process.env.DEV_USER_ID ?? null;

/** Test/dev helper to set the "logged-in" user. */
export function __setDevUser(userId: string | null): void {
  devUserId = userId;
}

/** Returns the authenticated user id, or throws if unauthenticated. */
export function getCurrentUserId(): string {
  if (!devUserId) {
    throw new Error("Unauthenticated: no current user");
  }
  return devUserId;
}
