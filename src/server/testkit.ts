import { randomUUID } from "node:crypto";
import { adminPrisma } from "./db.js";
import { provisionUser } from "./services/users.js";

export interface FreshUserOpts {
  baseCurrency?: string;
  budgetMethod?: "envelope" | "safe_to_spend" | "flexible";
}

/** Provision a throwaway user (email prefixed so cleanup can find it). */
export async function freshUser(opts: FreshUserOpts = {}) {
  return provisionUser({
    email: `t_${randomUUID()}@example.com`,
    baseCurrency: opts.baseCurrency ?? "USD",
    budgetMethod: opts.budgetMethod ?? "flexible",
  });
}

/** Remove all test users (cascades to their data). */
export async function cleanupTestUsers() {
  await adminPrisma.user.deleteMany({ where: { email: { startsWith: "t_" } } });
}
