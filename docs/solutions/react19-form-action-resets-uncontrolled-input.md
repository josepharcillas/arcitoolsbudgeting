---
category: react
tags: [react-19, server-actions, uncontrolled-input, form-reset, next-app-router]
problem: >-
  After a React 19 form action saved a value, the uncontrolled input showed the
  wrong (blank/stale) value even though the write succeeded and derived figures
  updated correctly.
date: 2026-07-12
origin: Slice 2 budget-targets grid (feat/slice2-budget-report)
---

# React 19 form actions reset the form; uncontrolled inputs then show stale values

## Symptom

The budget grid has one `<form action={serverAction}>` per category with an uncontrolled
`<input defaultValue={savedTarget}>` that saves on blur. After saving a target (e.g. 300),
the **Remaining** column updated correctly (300 − 42.50 = 257.50), proving the write landed —
but the target **input went blank**. A field that clearly holds a saved value looked empty.

## Root cause

Two behaviors compound:

1. **React 19 auto-resets a form after its action completes** (mimicking native form reset).
   The reset restores each field to its `defaultValue`.
2. **An uncontrolled input ignores later `defaultValue` prop changes.** Once mounted, changing
   `defaultValue` on re-render does not update the displayed value.

So the sequence is: submit → server saves → `revalidatePath` re-renders the tree with the new
`defaultValue` (e.g. "300.00") → but React's post-action reset + the uncontrolled input's
mount-time snapshot leave the DOM value out of sync with the freshly-fetched server value.

Note this is a *display* bug only — the data was correct throughout (the server-rendered HTML
on a fresh load showed `value="300.00"`; the derived Remaining was right).

## Fix

Force the input to **remount** when the saved value changes, by keying it on that value:

```tsx
<input
  key={r.targetMajor}          // remount when the saved value changes
  name="amount"
  defaultValue={r.targetMajor} // read fresh on each mount
  onBlur={(e) => {
    if (e.currentTarget.value !== e.currentTarget.defaultValue) {
      e.currentTarget.form?.requestSubmit();
    }
  }}
/>
```

While the user is typing, `targetMajor` (the server value) is unchanged, so the key is stable
and the typed value is preserved. On save, `targetMajor` changes → the key changes → React
remounts the input and it reads the new `defaultValue`. This sidesteps both the auto-reset
timing and the uncontrolled-input-ignores-defaultValue rule.

## Rule of thumb

When an **uncontrolled** input's source of truth is server data that a **form action** mutates,
key the input by that server value. Otherwise the React 19 form reset + uncontrolled semantics
will leave the field showing a stale value even though the write succeeded. (The alternative —
making it controlled — reintroduces client state this pattern was avoiding.)

## Verification note

Client-side DOM reads via injected eval were flaky here (racing revalidation re-renders and
input focus). The reliable ground truth was **curling the route and grepping the server-rendered
HTML** (`curl /budget | grep 'name="amount"'`) — no client JS, no timing. Prefer SSR-HTML
inspection over racing client evals when verifying server-derived field values.
