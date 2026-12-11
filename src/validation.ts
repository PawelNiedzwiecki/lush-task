import { z } from "zod";
import { ValidationError } from "./errors";

export function parseInput<S extends z.ZodType>(
  schema: S,
  input: unknown,
): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({
        path: issue.path.map(String).join("."),
        message: issue.message,
      })),
    );
  }
  return result.data;
}

export const idSchema = z.string().min(1, "ID must not be empty");

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Title must not be empty")
  .max(200, "Title must be at most 200 characters");
