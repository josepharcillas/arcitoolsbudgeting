import { PrismaClient } from "@prisma/client";
import type { Prisma } from "@prisma/client";

/**
 * Two clients, two roles (C1):
 *  - `appPrisma`  connects as the NON-OWNER role → always subject to RLS.
 *    All application/runtime data access MUST go through `withUser`.
 *  - `adminPrisma` connects as the OWNER role → bypasses RLS. Infra-only:
 *    user provisioning, FX feed writes, tests setup. Never used to serve
 *    user requests.
 */
const appUrl = process.env.DATABASE_URL;
const adminUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

export const appPrisma = new PrismaClient({
  datasources: { db: { url: appUrl } },
});

export const adminPrisma = new PrismaClient({
  datasources: { db: { url: adminUrl } },
});

/** A transaction-scoped Prisma client (what service functions receive). */
export type Tx = Prisma.TransactionClient;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuid(value: string, label = "id"): void {
  if (!UUID_RE.test(value)) {
    throw new Error(`Invalid ${label}: not a UUID`);
  }
}

/**
 * Run `fn` inside a DB transaction with the RLS session variable set to `userId`
 * (transaction-local). Every query inside is filtered to that user by Postgres.
 *
 * `userId` is validated as a UUID and bound as a parameter (never string-built),
 * closing the prompt-injection / arg-tampering hole: even a malicious caller
 * cannot widen the tenant scope.
 */
export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  assertUuid(userId, "userId");
  return appPrisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId}, true)`;
    return fn(tx);
  });
}
