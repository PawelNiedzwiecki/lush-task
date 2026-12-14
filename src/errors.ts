import { GraphQLError } from "graphql";
import { Prisma } from "../generated/prisma/client";

export type ErrorCode =
  | "NOT_FOUND"
  | "BAD_USER_INPUT"
  | "CONFLICT"
  | "INVALID_MOVE"
  | "INVALID_CURSOR";

export type Entity = "Task" | "TaskList";

export class AppError extends GraphQLError {
  readonly code: ErrorCode;

  constructor(
    message: string,
    code: ErrorCode,
    extensions: Record<string, unknown> = {},
  ) {
    super(message, { extensions: { ...extensions, code } });
    this.code = code;
  }
}

export class NotFoundError extends AppError {
  constructor(entity: Entity, id: string) {
    super(`${entity} not found: ${id}`, "NOT_FOUND", { entity, id });
  }
}

export type ValidationIssue = { path: string; message: string };

export class ValidationError extends AppError {
  constructor(issues: ValidationIssue[]) {
    super("Invalid input", "BAD_USER_INPUT", { issues });
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, "CONFLICT");
  }
}

export class InvalidMoveError extends AppError {
  constructor(position: number, max: number) {
    super(
      `Position ${position} is out of range. Use 0 to ${max}.`,
      "INVALID_MOVE",
      {
        position,
        max,
      },
    );
  }
}

export class InvalidCursorError extends AppError {
  constructor() {
    super(
      "Cursor does not match a task in this list. Start again from the first page.",
      "INVALID_CURSOR",
    );
  }
}

// Quick note from me: Prisma throws code P2025 when update or del targets a missing row so this will prevent clients to see raw Prisma
export function mapPrismaError(
  error: unknown,
  entity: Entity,
  id: string,
): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  ) {
    throw new NotFoundError(entity, id);
  }
  throw error;
}
