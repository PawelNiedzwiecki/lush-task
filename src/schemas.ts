import { z } from "zod";
import { titleSchema } from "./validation";

export const addTaskListSchema = z.object({
  title: titleSchema,
});
