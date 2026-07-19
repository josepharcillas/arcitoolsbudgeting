import {
  getBaseCurrency,
  getCategories,
  getFlexibleBudget,
  getMonthlyReport,
} from "@/server/app.js";
import { formatMinor } from "@/lib/money/money.js";
import { BudgetTargets, type BudgetRowData } from "../BudgetTargets.js";

export const dynamic = "force-dynamic";

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

export default async function BudgetPage() {
  const month = currentMonthKey();
  const [baseCurrency, categories, flex, report] = await Promise.all([
    getBaseCurrency(),
    getCategories(),
    getFlexibleBudget(month),
    getMonthlyReport(month),
  ]);

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const flexByCategory = new Map(flex.map((f) => [f.categoryId, f]));

  // One row per expense category, whether or not it has budget state this month.
  const rows: BudgetRowData[] = categories
    .filter((c) => c.kind === "expense")
    .map((c) => {
      const f = flexByCategory.get(c.id);
      const targetMinor = f?.targetMinor ?? 0n;
      return {
        categoryId: c.id,
        name: c.name,
        targetMajor: targetMinor === 0n ? "" : formatMinor(targetMinor, baseCurrency),
        hasTarget: targetMinor !== 0n,
        spentDisplay: formatMinor(f?.spentMinor ?? 0n, baseCurrency),
        remainingDisplay: formatMinor(f?.remainingMinor ?? 0n, baseCurrency),
        overspent: f?.overspent ?? false,
      };
    });

  const spendRows = [...report.spendingByCategory.entries()]
    .map(([catId, amountMinor]) => ({
      // Key by id (or a sentinel for uncategorized) — two categories can share a
      // display name, so keying by name would drop a row.
      key: catId ?? "__uncategorized__",
      name: catId ? (categoryById.get(catId)?.name ?? "Unknown") : "Uncategorized",
      amount: formatMinor(amountMinor, baseCurrency),
      amountMinor,
    }))
    .sort((a, b) => (b.amountMinor > a.amountMinor ? 1 : b.amountMinor < a.amountMinor ? -1 : 0));

  const monthLabel = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Budget</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Flexible tracking · {monthLabel} · base {baseCurrency}
      </p>

      {/* Monthly report */}
      <section className="mt-8">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
          This month
        </h2>
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Income" value={formatMinor(report.incomeMinor, baseCurrency)} tone="pos" />
          <Stat label="Expense" value={formatMinor(report.expenseMinor, baseCurrency)} tone="neg" />
          <Stat
            label="Net"
            value={formatMinor(report.netMinor, baseCurrency)}
            tone={report.netMinor < 0n ? "neg" : "pos"}
          />
        </div>

        {spendRows.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-2 text-xs font-medium text-neutral-500">Spending by category</h3>
            <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {spendRows.map((s) => (
                <li key={s.key} className="flex justify-between px-4 py-2 text-sm">
                  <span className="text-neutral-700">{s.name}</span>
                  <span className="font-mono tabular-nums text-neutral-900">
                    {s.amount} {baseCurrency}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Budget targets */}
      <section className="mt-8">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Monthly targets
        </h2>
        <BudgetTargets rows={rows} month={month} />
        <p className="mt-2 text-xs text-neutral-400">
          Edit a target and tab/click away to save. Amounts are in {baseCurrency}.
        </p>
      </section>
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "pos" | "neg" }) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3">
      <div className="text-xs text-neutral-500">{label}</div>
      <div
        className={`mt-0.5 font-mono text-lg tabular-nums ${
          tone === "neg" ? "text-red-600" : "text-emerald-600"
        }`}
      >
        {value}
      </div>
    </div>
  );
}
