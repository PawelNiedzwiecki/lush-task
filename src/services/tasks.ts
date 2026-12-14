import type { Prisma, Task } from "../../generated/prisma/client";
import { prisma } from "../db";
import { InvalidCursorError, InvalidMoveError, NotFoundError } from "../errors";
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

async function moveWithinList(tx: Tx, task: Task, position: number) {
  const listSize = await tx.task.count({
    where: { listId: task.listId },
  });

  if (position > listSize - 1)
    throw new InvalidMoveError(position, listSize - 1);

  if (position < task.position) {
    await shift(tx, task.listId, { gte: position, lt: task.position }, 1);
  } else {
    await shift(tx, task.listId, { gt: task.position, lte: position }, -1);
  }
}

async function moveAcrossLists(
  tx: Tx,
  task: Task,
  toListId: string,
  position: number,
) {
  const listSize = await tx.task.count({
    where: { listId: toListId },
  });

  if (position > listSize) throw new InvalidMoveError(position, listSize);

  await shift(tx, task.listId, { gt: task.position }, -1);
  await shift(tx, toListId, { gte: position }, 1);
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

      if (isTheSameList) {
        await moveWithinList(tx, task, input.position);
      } else {
        await moveAcrossLists(tx, task, destinationList, input.position);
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

export async function taskPageFilter(args: {
  listId: string;
  completed?: boolean;
  after?: string;
}): Promise<Prisma.TaskWhereInput> {
  const list = await prisma.taskList.findUnique({
    where: { id: args.listId },
    select: { id: true },
  });
  if (!list) throw new NotFoundError("TaskList", args.listId);

  if (args.after === undefined) {
    return { listId: args.listId, completed: args.completed };
  }

  const cursor = await prisma.task.findUnique({
    where: { id: args.after },
    select: { listId: true, position: true },
  });
  if (!cursor || cursor.listId !== args.listId) throw new InvalidCursorError();

  return {
    listId: args.listId,
    completed: args.completed,
    position: { gt: cursor.position },
  };
}
