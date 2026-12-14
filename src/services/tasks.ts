import { InvalidMoveError } from "../errors";
import { withListLocks, withTaskLocks } from "../locking";

export function addTask(input: {
  listId: string;
  title: string;
}): Promise<string> {
  return withListLocks([input.listId], async (tx) => {
    const position = await tx.task.count({ where: { listId: input.listId } });
    const task = await tx.task.create({
      data: { listId: input.listId, title: input.title, position },
      select: { id: true },
    });
    return task.id;
  });
}

export async function deleteTask(id: string): Promise<void> {
  await withTaskLocks(id, [], async (tx, task) => {
    await tx.task.delete({ where: { id } });
    await tx.task.updateMany({
      where: { listId: task.listId, position: { gt: task.position } },
      data: { position: { decrement: 1 } },
    });
  });
}

export async function moveTask(input: {
  taskId: string;
  toListId?: string;
  position: number;
}): Promise<string> {
  return withTaskLocks(
    input.taskId,
    input.toListId ? [input.toListId] : [],
    async (tx, task) => {
      if (!input.toListId && input.position === task.position) return task.id;

      const destinationList = input.toListId ?? task.listId;

      const listSize = await tx.task.count({
        where: { listId: destinationList },
      });

      if (input.toListId && input.toListId !== task.listId) {
        if (input.position > listSize)
          throw new InvalidMoveError(input.position, listSize);

        await tx.task.updateMany({
          where: {
            listId: task.listId,
            position: { gt: task.position },
          },
          data: {
            position: { decrement: 1 },
          },
        });
        await tx.task.updateMany({
          where: {
            listId: input.toListId,
            position: { gte: input.position },
          },
          data: {
            position: { increment: 1 },
          },
        });
      } else {
        if (input.position > listSize - 1)
          throw new InvalidMoveError(input.position, listSize - 1);

        if (input.position < task.position) {
          await tx.task.updateMany({
            where: {
              listId: destinationList,
              position: { gte: input.position, lt: task.position },
            },
            data: {
              position: { increment: 1 },
            },
          });
        } else {
          await tx.task.updateMany({
            where: {
              listId: destinationList,
              position: { gt: task.position, lte: input.position },
            },
            data: {
              position: { decrement: 1 },
            },
          });
        }
      }

      await tx.task.updateMany({
        where: { id: input.taskId, listId: task.listId },
        data: {
          listId: destinationList,
          position: input.position,
        },
      });

      return task.id;
    },
  );
}
