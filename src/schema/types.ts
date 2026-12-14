import { builder } from "../builder";
import { listTasksArgsSchema } from "../schemas";
import { parseInput } from "../validation";

builder.prismaObject("TaskList", {
  description: "An ordered collection of tasks.",
  fields: (t) => ({
    id: t.exposeID("id", { description: "Unique identifier." }),
    title: t.exposeString("title", {
      description: "Display name of the list.",
    }),
    createdAt: t.string({
      description: "Creation time, ISO 8601.",
      resolve: (list) => list.createdAt.toISOString(),
    }),
    tasks: t.relation("tasks", {
      description:
        "First page of tasks in list order. Use `Query.tasks` with `after` to read further.",
      args: {
        completed: t.arg.boolean({
          description: "Only tasks with this completion status.",
        }),
        first: t.arg.int({
          description: "Page size. Default 20, maximum 100.",
        }),
      },
      query: (args) => {
        const { completed, first } = parseInput(listTasksArgsSchema, args);
        return {
          where: { completed },
          orderBy: { position: "asc" },
          take: first,
        };
      },
    }),
  }),
});

builder.prismaObject("Task", {
  description: "A single item in a task list.",
  fields: (t) => ({
    id: t.exposeID("id", { description: "Unique identifier." }),
    title: t.exposeString("title", { description: "What needs doing." }),
    completed: t.exposeBoolean("completed", {
      description: "Whether the task is done.",
    }),
    position: t.exposeInt("position", {
      description: "Zero-based place in its list.",
    }),
    createdAt: t.string({
      description: "Creation time, converted to ISO 8601.",
      resolve: (task) => task.createdAt.toISOString(),
    }),
    list: t.relation("list", { description: "The list this task belongs to." }),
  }),
});
