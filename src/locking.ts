import type { Prisma } from "../generated/prisma/client";
import { prisma } from "./db";
import { mapPrismaError } from "./errors";

export type Tx = Prisma.TransactionClient;

export function withListLocks<T>(
  listIds: string[],
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const ids = [...new Set(listIds)].sort();
  return prisma.$transaction(async (tx) => {
    for (const id of ids) {
      await tx.taskList
        .update({
          where: { id },
          data: { revision: { increment: 1 } },
          select: { id: true },
        })
        .catch((error) => mapPrismaError(error, "TaskList", id));
    }
    return fn(tx);
  });
}
