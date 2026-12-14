import { afterAll, beforeEach } from "vitest";
import { prisma } from "../src/db";

if (!process.env.DATABASE_URL?.includes("lush_test")) {
  throw new Error(
    "Refusing to run tests against a database that is not lush_test",
  );
}

beforeEach(async () => {
  await prisma.taskList.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});
