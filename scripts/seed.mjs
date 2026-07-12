// Dev seed: provisions a demo user + accounts/categories/allocation so the UI
// has something to render. Uses the OWNER connection (bypasses RLS) — dev only.
// Run: node --env-file=.env scripts/seed.mjs
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DIRECT_URL ?? process.env.DATABASE_URL } },
});

const EMAIL = "demo@arcitools.local";

async function main() {
  const user = await prisma.user.upsert({
    where: { email: EMAIL },
    update: {},
    create: { email: EMAIL, baseCurrency: "USD", budgetMethod: "flexible" },
  });

  const accountCount = await prisma.account.count({ where: { userId: user.id } });
  if (accountCount === 0) {
    await prisma.account.createMany({
      data: [
        { userId: user.id, name: "Checking", type: "checking", currency: "USD", startingBalanceMinor: 250_000n },
        { userId: user.id, name: "Cash", type: "cash", currency: "USD", startingBalanceMinor: 5_000n },
      ],
    });
  }

  const catCount = await prisma.category.count({ where: { userId: user.id } });
  if (catCount === 0) {
    await prisma.category.createMany({
      data: [
        { userId: user.id, name: "Salary", kind: "income" },
        { userId: user.id, name: "Groceries", kind: "expense" },
        { userId: user.id, name: "Dining", kind: "expense" },
        { userId: user.id, name: "Transport", kind: "expense" },
      ],
    });
  }

  console.log(`DEV_USER_ID=${user.id}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
