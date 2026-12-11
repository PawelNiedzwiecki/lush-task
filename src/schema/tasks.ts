import { builder } from "../builder";
import { prisma } from "../db";
import { addTaskSchema } from "../schemas";
import { addTask } from "../services/tasks";
import { parseInput } from "../validation";

const AddTaskInput = builder.inputType("AddTaskInput", {
  description: "Fields for creating a task.",
  fields: (t) => ({
    listId: t.id({ required: true, description: "List to add the task to." }),
    title: t.string({ required: true, description: "What needs doing." }),
  }),
});

builder.mutationField("addTask", (t) =>
  t.prismaField({
    type: "Task",
    description: "Add a task to the end of a list.",
    args: { input: t.arg({ type: AddTaskInput, required: true }) },
    resolve: async (query, _root, args) => {
      const input = parseInput(addTaskSchema, args.input);
      const id = await addTask(input);
      return prisma.task.findUniqueOrThrow({ ...query, where: { id } });
    },
  }),
);
