import { expect } from "vitest";
import { prisma } from "../src/db";

export function createList(title: string, taskTitles: string[] = []) {
  return prisma.taskList.create({
    data: {
      title,
      tasks: {
        create: taskTitles.map((taskTitle, position) => ({
          title: taskTitle,
          position,
        })),
      },
    },
  });
}

export async function titles(listId: string): Promise<string[]> {
  const tasks = await prisma.task.findMany({
    where: { listId },
    orderBy: { position: "asc" },
  });
  return tasks.map((task) => task.title);
}

export async function idOf(listId: string, title: string): Promise<string> {
  const task = await prisma.task.findFirstOrThrow({ where: { listId, title } });
  return task.id;
}

export async function expectDensePositions(listId: string): Promise<void> {
  const tasks = await prisma.task.findMany({
    where: { listId },
    orderBy: { position: "asc" },
    select: { position: true },
  });
  const found = tasks.map((task) => task.position);
  expect(found).toEqual(found.map((_, index) => index));
}
