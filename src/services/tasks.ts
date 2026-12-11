import { withListLocks } from "../locking";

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
