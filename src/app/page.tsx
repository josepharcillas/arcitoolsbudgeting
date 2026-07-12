import { getAccounts, getBalances, getCategories, getTransactions } from "@/server/app.js";
import { formatMinor } from "@/lib/money/money.js";
import { TransactionForm, type AccountOption, type CategoryOption } from "./TransactionForm.js";

// Always render fresh — this screen reflects just-entered transactions.
export const dynamic = "force-dynamic";

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

export default async function Home() {
  const monthKey = currentMonthKey();
  const [accounts, categories, transactions, balances] = await Promise.all([
    getAccounts(),
    getCategories(),
    getTransactions(monthKey),
    getBalances(),
  ]);

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const accountOptions: AccountOption[] = accounts.map((a) => ({
    id: a.id,
    name: a.name,
    currency: a.currency,
  }));
  const categoryOptions: CategoryOption[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind as "income" | "expense",
  }));

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">arcitoolsbudget</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Manual entry · {new Date(`${monthKey}-01T00:00:00Z`).toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </p>
      </header>

      {/* Account balances */}
      <section className="mb-8">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Balances
        </h2>
        {balances.length === 0 ? (
          <p className="text-sm text-neutral-400">No accounts.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {balances.map((b) => (
              <div
                key={b.accountId}
                className="rounded-lg border border-neutral-200 bg-white px-4 py-3"
              >
                <div className="text-xs text-neutral-500">{b.name}</div>
                <div className="mt-0.5 font-mono text-lg tabular-nums text-neutral-900">
                  {formatMinor(b.balanceMinor, b.currency)}{" "}
                  <span className="text-xs text-neutral-400">{b.currency}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Manual entry */}
      <section className="mb-10 rounded-xl border border-neutral-200 bg-neutral-50 p-5">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Add transaction
        </h2>
        <TransactionForm accounts={accountOptions} categories={categoryOptions} />
      </section>

      {/* Recent transactions */}
      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
          This month · {transactions.length} transaction{transactions.length === 1 ? "" : "s"}
        </h2>
        {transactions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-400">
            Nothing yet. Add your first transaction above.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
            {transactions.map((t) => {
              const account = accountById.get(t.accountId);
              const category = t.categoryId ? categoryById.get(t.categoryId) : null;
              const currency = account?.currency ?? "USD";
              const outflow = t.amountMinor < 0n;
              return (
                <li key={t.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-neutral-900">{t.payee}</div>
                    <div className="mt-0.5 text-xs text-neutral-500">
                      {t.date.toISOString().slice(0, 10)} · {category?.name ?? "Uncategorized"} ·{" "}
                      {account?.name ?? "—"}
                    </div>
                  </div>
                  <div
                    className={`shrink-0 font-mono text-sm tabular-nums ${
                      outflow ? "text-neutral-900" : "text-emerald-600"
                    }`}
                  >
                    {outflow ? "" : "+"}
                    {formatMinor(t.amountMinor, currency)} {currency}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
