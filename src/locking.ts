import type { Prisma, Task } from "../generated/prisma/client";
import { prisma } from "./db";
import { ConflictError, mapPrismaError, NotFoundError } from "./errors";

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

const RETRY = Symbol("retry");
const MAX_ATTEMPTS = 3;

export async function withTaskLocks<T>(
  taskId: string,
  extraListIds: string[],
  fn: (tx: Tx, task: Task) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const found = await prisma.task.findUnique({
      where: { id: taskId },
      select: { listId: true },
    });

    if (!found) throw new NotFoundError("Task", taskId);

    const result = await withListLocks(
      [found.listId, ...extraListIds],
      async (tx) => {
        const task = await tx.task.findUnique({ where: { id: taskId } });
        if (!task) throw new NotFoundError("Task", taskId);
        if (task.listId !== found.listId) return RETRY;
        return fn(tx, task);
      },
    );

    if (result !== RETRY) return result;
  }
  throw new ConflictError("Task was changed by another request. Try again.");
}
