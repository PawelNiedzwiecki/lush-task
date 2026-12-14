import { prisma } from "../src/db";

type SeedTask = { title: string; completed?: boolean };
type SeedList = { title: string; tasks: SeedTask[] };

const lists: SeedList[] = [
  {
    title: "Groceries",
    tasks: [
      { title: "Milk" },
      { title: "Eggs", completed: true },
      { title: "Bread" },
      { title: "Coffee beans", completed: true },
      { title: "Apples" },
    ],
  },
  {
    title: "Work",
    tasks: [
      { title: "Review pull request" },
      { title: "Write weekly update", completed: true },
      { title: "Plan next sprint" },
      { title: "Book meeting room" },
    ],
  },
  {
    title: "Weekend",
    tasks: [
      { title: "Laundry" },
      { title: "Call family", completed: true },
      { title: "Cook" },
    ],
  },
  { title: "Empty list", tasks: [] },
  {
    title: "Long list (25 tasks)",
    tasks: Array.from({ length: 25 }, (_, index) => ({
      title: `Task ${index + 1}`,
      completed: (index + 1) % 3 === 0,
    })),
  },
];

await prisma.taskList.deleteMany();

for (const list of lists) {
  const created = await prisma.taskList.create({
    data: {
      title: list.title,
      tasks: {
        create: list.tasks.map((task, position) => ({
          title: task.title,
          completed: task.completed ?? false,
          position,
        })),
      },
    },
  });
  console.log(`${created.id}  ${list.title}  (${list.tasks.length} tasks)`);
}

await prisma.$disconnect();
