import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { withUser } from "../db.js";
import { freshUser, cleanupTestUsers } from "../testkit.js";
import { createAccount, listAccounts } from "./accounts.js";
import { createCategory } from "./categories.js";
import { createTransaction } from "./transactions.js";
import { deleteUserCompletely } from "./users.js";

describe("C1 tenant isolation (RLS) — scenario 6", () => {
  let userA: { id: string };
  let userB: { id: string };
  let aAccountId: string;
  let aCategoryId: string;

  beforeAll(async () => {
    await cleanupTestUsers();
    userA = await freshUser();
    userB = await freshUser();

    await withUser(userA.id, async (tx) => {
      const acct = await createAccount(tx, userA.id, {
        name: "A Checking",
        type: "checking",
        currency: "USD",
        startingBalanceMinor: 100_000n,
      });
      const cat = await createCategory(tx, userA.id, { name: "Food", kind: "expense" });
      aAccountId = acct.id;
      aCategoryId = cat.id;
      await createTransaction(tx, userA.id, {
        accountId: acct.id,
        categoryId: cat.id,
        date: "2026-06-03",
        payee: "Grocer",
        amountMinor: 3_000n,
        type: "outflow",
      });
    });
  });

  afterAll(cleanupTestUsers);

  it("user B sees none of user A's accounts", async () => {
    const accounts = await withUser(userB.id, (tx) => listAccounts(tx));
    expect(accounts).toHaveLength(0);
  });

  it("user B cannot read user A's account by id (default deny)", async () => {
    const found = await withUser(userB.id, (tx) =>
      tx.account.findUnique({ where: { id: aAccountId } }),
    );
    expect(found).toBeNull();
  });

  it("user B cannot read user A's transactions", async () => {
    const txns = await withUser(userB.id, (tx) => tx.transaction.findMany({}));
    expect(txns).toHaveLength(0);
  });

  it("user B cannot read user A's category_month_state", async () => {
    const states = await withUser(userB.id, (tx) => tx.categoryMonthState.findMany({}));
    expect(states).toHaveLength(0);
  });

  it("user B cannot create a transaction against user A's account", async () => {
    await expect(
      withUser(userB.id, (tx) =>
        createTransaction(tx, userB.id, {
          accountId: aAccountId,
          categoryId: aCategoryId,
          date: "2026-06-04",
          payee: "Hijack",
          amountMinor: 9_999n,
          type: "outflow",
        }),
      ),
    ).rejects.toThrow(/Account not found/);
  });

  it("user A still sees their own data (control)", async () => {
    const accounts = await withUser(userA.id, (tx) => listAccounts(tx));
    expect(accounts).toHaveLength(1);
    expect(accounts[0]!.name).toBe("A Checking");
  });

  it("GDPR erasure removes a user and all their data", async () => {
    const victim = await freshUser();
    await withUser(victim.id, async (tx) => {
      await createAccount(tx, victim.id, { name: "tmp", type: "checking", currency: "USD" });
    });
    await deleteUserCompletely(victim.id);
    const accounts = await withUser(victim.id, (tx) => tx.account.findMany({}));
    expect(accounts).toHaveLength(0);
  });
});
