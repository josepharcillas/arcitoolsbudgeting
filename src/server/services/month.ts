import { monthKeyOf } from "@/lib/engine/derivations.js";
import type { MonthKey } from "@/lib/engine/types.js";

/** "YYYY-MM" → first-of-month UTC Date (how months are stored). */
export function monthKeyToDate(monthKey: MonthKey): Date {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) throw new Error(`Invalid month key: ${monthKey}`);
  return new Date(`${monthKey}-01T00:00:00.000Z`);
}

/** Stored month Date → "YYYY-MM". */
export function dateToMonthKey(d: Date): MonthKey {
  return monthKeyOf(d);
}
