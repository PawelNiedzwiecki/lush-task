import { builder } from "../builder";
import { prisma } from "../db";
import { addTaskListSchema } from "../schemas";
import { parseInput } from "../validation";

const AddTaskListInput = builder.inputType("AddTaskListInput", {
  description: "Fields for creating a task list.",
  fields: (t) => ({
    title: t.string({
      required: true,
      description: "Display name of the list.",
    }),
  }),
});

builder.mutationField("addTaskList", (t) =>
  t.prismaField({
    type: "TaskList",
    description: "Create an empty task list.",
    args: { input: t.arg({ type: AddTaskListInput, required: true }) },
    resolve: (query, _root, args) => {
      const { title } = parseInput(addTaskListSchema, args.input);
      return prisma.taskList.create({ ...query, data: { title } });
    },
  }),
);

builder.queryField("taskLists", (t) =>
  t.prismaField({
    type: ["TaskList"],
    description: "All task lists, oldest first.",
    resolve: (query) =>
      prisma.taskList.findMany({
        ...query,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
  }),
);
