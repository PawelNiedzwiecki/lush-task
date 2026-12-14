import { describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { createList, titles } from "./helpers";

describe("test database", () => {
  it("returns tasks in position order", async () => {
    const list = await createList("Groceries", ["Milk", "Eggs", "Bread"]);
    expect(await titles(list.id)).toEqual(["Milk", "Eggs", "Bread"]);
  });

  it("is empty at the start of each test", async () => {
    expect(await prisma.taskList.count()).toBe(0);
  });
});
