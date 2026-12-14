import { z } from "zod";
import { idSchema, titleSchema } from "./validation";

export const addTaskListSchema = z.object({
  title: titleSchema,
});

export const addTaskSchema = z.object({
  listId: idSchema,
  title: titleSchema,
});

export const updateTaskSchema = z
  .object({
    id: idSchema,
    title: titleSchema.optional(),
    completed: z.boolean().optional(),
  })
  .refine(
    (input) => input.title !== undefined || input.completed !== undefined,
    {
      message: "Provide at least one of title or completed",
    },
  );

export const moveTaskSchema = z.object({
  taskId: idSchema,
  toListId: idSchema.optional(),
  position: z.number().int().min(0),
});
