import { InvalidMoveError } from "../errors";
import { type Tx, withListLocks, withTaskLocks } from "../locking";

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

type PositionRange = { gt?: number; gte?: number; lt?: number; lte?: number };

async function shift(tx: Tx, listId: string, range: PositionRange, by: 1 | -1) {
  await tx.task.updateMany({
    where: { listId, position: range },
    data: { position: { increment: by } },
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
      const isTheSameList = !input.toListId || input.toListId === task.listId;

      if (isTheSameList && input.position === task.position) return task.id;

      const destinationList = input.toListId ?? task.listId;

      const listSize = await tx.task.count({
        where: { listId: destinationList },
      });

      if (!isTheSameList) {
        if (input.position > listSize)
          throw new InvalidMoveError(input.position, listSize);

        await shift(tx, task.listId, { gt: task.position }, -1);
        await shift(tx, destinationList, { gte: task.position }, 1);
      } else {
        if (input.position > listSize - 1)
          throw new InvalidMoveError(input.position, listSize - 1);

        if (input.position < task.position) {
          await shift(
            tx,
            destinationList,
            { gte: input.position, lt: task.position },
            1,
          );
        } else {
          await shift(
            tx,
            destinationList,
            { gt: task.position, lte: input.position },
            -1,
          );
        }
      }

      await tx.task.update({
        where: { id: input.taskId },
        data: {
          listId: destinationList,
          position: input.position,
        },
      });

      return task.id;
    },
  );
}
