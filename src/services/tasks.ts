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
