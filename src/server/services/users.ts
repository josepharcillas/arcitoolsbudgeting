import { z } from "zod";
import { adminPrisma } from "../db.js";
import { isSupportedCurrency } from "@/lib/money/currencies.js";

/**
 * User provisioning runs on the ADMIN (owner) client because creating/looking up
 * a user happens before an RLS session exists (the bootstrap problem). This is
 * infra, not request-serving. Real auth (Clerk) will own this path in Phase 2.
 */
const provisionSchema = z.object({
  email: z.string().email(),
  baseCurrency: z.string().refine(isSupportedCurrency, "unsupported currency"),
  budgetMethod: z.enum(["envelope", "safe_to_spend", "flexible"]).default("flexible"),
});

export async function provisionUser(input: z.input<typeof provisionSchema>) {
  const data = provisionSchema.parse(input);
  return adminPrisma.user.create({ data });
}

/** GDPR right-to-erasure: full hard delete via admin path (cascades by FK). */
export async function deleteUserCompletely(userId: string): Promise<void> {
  await adminPrisma.user.delete({ where: { id: userId } });
}
