import { z } from "zod";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const idSchema = z.string().min(1, "ID must not be empty");

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Title must not be empty")
  .max(200, "Title must be at most 200 characters");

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

// GraphQL clients may send null for an unset argument; treat it as omitted. I added this just in. case this would happen
export const tasksArgsSchema = z.object({
  listId: idSchema,
  completed: z
    .boolean()
    .nullish()
    .transform((value) => value ?? undefined),
  first: z
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .nullish()
    .transform((value) => value ?? DEFAULT_PAGE_SIZE),
  after: idSchema.nullish().transform((value) => value ?? undefined),
});

export const listTasksArgsSchema = tasksArgsSchema.pick({
  completed: true,
  first: true,
});
