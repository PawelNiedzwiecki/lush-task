import { z } from "zod";
import { idSchema, titleSchema } from "./validation";

export const addTaskListSchema = z.object({
  title: titleSchema,
});

export const addTaskSchema = z.object({
  listId: idSchema,
  title: titleSchema,
});
