import { builder } from "../builder";
import { prisma } from "../db";
import { mapPrismaError } from "../errors";
import {
  addTaskSchema,
  idSchema,
  moveTaskSchema,
  tasksArgsSchema,
  updateTaskSchema,
} from "../schemas";
import {
  addTask,
  deleteTask,
  moveTask,
  taskPageFilter,
} from "../services/tasks";
import { parseInput } from "../validation";

builder.queryField("task", (t) =>
  t.prismaField({
    type: "Task",
    description: "A single task by id.",
    args: { id: t.arg.id({ required: true }) },
    resolve: (query, _root, args) => {
      const id = parseInput(idSchema, args.id);
      return prisma.task
        .findUniqueOrThrow({ ...query, where: { id } })
        .catch((error) => mapPrismaError(error, "Task", id));
    },
  }),
);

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

const UpdateTaskInput = builder.inputType("UpdateTaskInput", {
  description: "Fields for updating a task. Only the fields you send change.",
  fields: (t) => ({
    id: t.id({ required: true, description: "Task to update." }),
    title: t.string({ description: "New title." }),
    completed: t.boolean({ description: "New completion status." }),
  }),
});

builder.mutationField("updateTask", (t) =>
  t.prismaField({
    type: "Task",
    description: "Update the title and/or completion status of a task.",
    args: { input: t.arg({ type: UpdateTaskInput, required: true }) },
    resolve: (query, _root, args) => {
      const { id, title, completed } = parseInput(updateTaskSchema, args.input);
      return prisma.task
        .update({ ...query, where: { id }, data: { title, completed } })
        .catch((error) => mapPrismaError(error, "Task", id));
    },
  }),
);

builder.mutationField("deleteTask", (t) =>
  t.prismaField({
    type: "Task",
    description:
      "Delete a task and close the gap it leaves in its list. Returns the task as it was just before deletion.",
    args: { id: t.arg.id({ required: true }) },
    resolve: async (query, _root, args) => {
      const id = parseInput(idSchema, args.id);
      const task = await prisma.task
        .findUniqueOrThrow({ ...query, where: { id } })
        .catch((error) => mapPrismaError(error, "Task", id));
      await deleteTask(id);
      return task;
    },
  }),
);

const MoveTaskInput = builder.inputType("MoveTaskInput", {
  description: "Where to move a task.",
  fields: (t) => ({
    taskId: t.id({ required: true, description: "Task to move." }),
    toListId: t.id({
      description: "Destination list. Omit to stay in the same list.",
    }),
    position: t.int({
      required: true,
      description: "Zero-based index in the destination list after the move.",
    }),
  }),
});

builder.mutationField("moveTask", (t) =>
  t.prismaField({
    type: "Task",
    description:
      "Move a task within its list, or into another list at a given position.",
    args: { input: t.arg({ type: MoveTaskInput, required: true }) },
    resolve: async (query, _root, args) => {
      const input = parseInput(moveTaskSchema, args.input);
      const id = await moveTask(input);
      return prisma.task.findUniqueOrThrow({ ...query, where: { id } });
    },
  }),
);

builder.queryField("tasks", (t) =>
  t.prismaField({
    type: ["Task"],
    description: "Tasks in a list, in list order, one page at a time.",
    args: {
      listId: t.arg.id({ required: true, description: "List to read." }),
      completed: t.arg.boolean({
        description: "Only tasks with this completion status.",
      }),
      first: t.arg.int({ description: "Page size. Default 20, maximum 100." }),
      after: t.arg.id({
        description: "Cursor: the id of the last task on the previous page.",
      }),
    },
    resolve: async (query, _root, args) => {
      const { first, ...filter } = parseInput(tasksArgsSchema, args);
      const where = await taskPageFilter(filter);
      return prisma.task.findMany({
        ...query,
        where,
        orderBy: { position: "asc" },
        take: first,
      });
    },
  }),
);
