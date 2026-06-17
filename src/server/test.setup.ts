import { afterAll } from "vitest";
import { appPrisma, adminPrisma } from "./db.js";

// Release pooled connections so vitest can exit cleanly after each file.
afterAll(async () => {
  await appPrisma.$disconnect();
  await adminPrisma.$disconnect();
});
