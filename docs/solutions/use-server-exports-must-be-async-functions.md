---
category: nextjs
tags: [next-app-router, server-actions, use-server, useActionState, build-error]
problem: >-
  A Next.js "use server" module crashed at action-invocation time with
  'A "use server" file can only export async functions, found object.'
date: 2026-07-12
origin: Slice 1 manual-entry UI (feat/phase1-engine)
---

# `"use server"` files may export only async functions

## Symptom

Submitting the manual-entry form produced a runtime `Application error: a server-side
exception has occurred` (digest only, no useful client message). The server log showed the
real cause:

```
Error: A "use server" file can only export async functions, found object.
  at ensureServerEntryExports (next-flight-loader/action-validate.ts)
```

Notably, **`tsc --noEmit` passed** — this is a Next build/runtime contract, not a type error,
so typecheck alone will not catch it. It only surfaced when the action was actually invoked
by driving the UI.

## Root cause

The action file (`src/app/actions.ts`) was marked `"use server"` and, alongside the async
`addTransactionAction`, also exported a **plain object** and a value constant:

```ts
"use server";
export const initialAddTxnState: AddTxnState = { ok: null }; // ← object export → crash
export async function addTransactionAction(...) { ... }
```

Next.js treats every export of a `"use server"` module as a callable server action reference
and validates at load that each is a function. A non-function export (object, const, class)
fails that check. (Type-only exports like `export interface` are erased and are fine.)

## Fix

Move every non-function export out of the `"use server"` file into a plain module that both
the action and the client component import:

```ts
// src/app/txnFormState.ts  (no "use server")
export interface AddTxnState { ok: boolean | null; error?: string; submittedAt?: number }
export const initialAddTxnState: AddTxnState = { ok: null };
```

```ts
// src/app/actions.ts
"use server";
import type { AddTxnState } from "./txnFormState.js"; // type-only import is fine
export async function addTransactionAction(prev: AddTxnState, fd: FormData): Promise<AddTxnState> { ... }
```

The client component imports the runtime `initialAddTxnState` from `txnFormState.js` and the
action from `actions.js`.

## Rule of thumb

A `"use server"` file is an *action manifest*: **async functions only.** Put shared state
shapes, constants, and the `useActionState` initial value in a separate non-server module.
The same applies to `"use server"` inline in a component — you can't co-locate a helper
object there either.

## How this was caught

Verifying by **driving the real UI** (submitting the form in a browser), not just running
`tsc`/unit tests. The bug lives entirely in the server-action runtime contract, which has no
type or unit-test surface — a reminder that build-clean ≠ works.
