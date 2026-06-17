export default function Home() {
  const built = [
    "Money core — integer minor units, banker's rounding, FX conversion",
    "Budget engine — flexible tracking, carryover, account balances",
    "Postgres schema + Row-Level Security (per-user isolation)",
    "Service layer — accounts, categories, transactions, budget, reports",
  ];
  const next = [
    "Fast manual-entry UI (keyboard-first)",
    "Multi-currency UI + envelope / safe-to-spend (Phase 1.5)",
    "AI auto-categorization (Phase 2a)",
    "Chat, insights, forecast & anomaly (Phase 2b)",
  ];

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">arcitoolsbudget</h1>
      <p className="mt-2 text-neutral-600">
        Global, multi-currency personal-finance budgeting with an AI layer. Phase&nbsp;1 core engine
        is in place.
      </p>

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Built</h2>
        <ul className="mt-3 space-y-2">
          {built.map((b) => (
            <li key={b} className="flex gap-2 text-neutral-800">
              <span aria-hidden>✓</span>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Next</h2>
        <ul className="mt-3 space-y-2">
          {next.map((n) => (
            <li key={n} className="flex gap-2 text-neutral-500">
              <span aria-hidden>○</span>
              <span>{n}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
