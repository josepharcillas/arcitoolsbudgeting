import { z } from "zod";
import type { Tx } from "../db.js";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  kind: z.enum(["income", "expense"]),
  group: z.string().max(120).optional(),
});

export async function createCategory(tx: Tx, userId: string, input: z.input<typeof createSchema>) {
  const data = createSchema.parse(input);
  return tx.category.create({ data: { ...data, userId } });
}

export async function listCategories(tx: Tx) {
  return tx.category.findMany({ where: { archived: false }, orderBy: { name: "asc" } });
}
