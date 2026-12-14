import { describe, expect, it } from "vitest";
import { moveTaskSchema } from "../src/schemas";
import { moveTask } from "../src/services/tasks";
import { createList, expectDensePositions, idOf, titles } from "./helpers";

const INITIAL = ["Milk", "Eggs", "Bread", "Lemon", "Salad"];

describe("moveTask tests", () => {
  it("rejects a negative position at the schema level", () => {
    expect(
      moveTaskSchema.safeParse({ taskId: "x", position: -1 }).success,
    ).toBe(false);
  });

  describe("moveTask within a list", () => {
    it.each([
      {
        case: "down",
        title: "Milk",
        position: 2,
        expected: ["Eggs", "Bread", "Milk", "Lemon", "Salad"],
      },
      {
        case: "up",
        title: "Lemon",
        position: 1,
        expected: ["Milk", "Lemon", "Eggs", "Bread", "Salad"],
      },
      {
        case: "to start",
        title: "Salad",
        position: 0,
        expected: ["Salad", "Milk", "Eggs", "Bread", "Lemon"],
      },
      {
        case: "to end",
        title: "Milk",
        position: 4,
        expected: ["Eggs", "Bread", "Lemon", "Salad", "Milk"],
      },
      {
        case: "adjacent swap",
        title: "Eggs",
        position: 2,
        expected: ["Milk", "Bread", "Eggs", "Lemon", "Salad"],
      },
      { case: "same position", title: "Bread", position: 2, expected: INITIAL },
    ])(
      "moves $title to $position ($case)",
      async ({ title, position, expected }) => {
        const list = await createList("Groceries", INITIAL);
        const taskId = await idOf(list.id, title);

        await moveTask({ taskId, position });

        await expectDensePositions(list.id);
        expect(await titles(list.id)).toEqual(expected);
      },
    );

    it("treats toListId equal to its own list as a move within the list", async () => {
      const list = await createList("Groceries", INITIAL);
      const taskId = await idOf(list.id, "Milk");

      await moveTask({ taskId, toListId: list.id, position: 2 });

      await expectDensePositions(list.id);
      expect(await titles(list.id)).toEqual([
        "Eggs",
        "Bread",
        "Milk",
        "Lemon",
        "Salad",
      ]);
    });
  });
  async function setupTwoLists() {
    const a = await createList("A", ["a1", "a2", "a3"]);
    const b = await createList("B", ["b1", "b2", "b3"]);
    return { a, b };
  }

  describe("moveTask across lists", () => {
    it.each([
      {
        case: "to the start",
        title: "a2",
        position: 0,
        expectedA: ["a1", "a3"],
        expectedB: ["a2", "b1", "b2", "b3"],
      },
      {
        case: "to the middle",
        title: "a2",
        position: 1,
        expectedA: ["a1", "a3"],
        expectedB: ["b1", "a2", "b2", "b3"],
      },
      {
        case: "to the end",
        title: "a2",
        position: 3,
        expectedA: ["a1", "a3"],
        expectedB: ["b1", "b2", "b3", "a2"],
      },
      {
        case: "first task out of source",
        title: "a1",
        position: 0,
        expectedA: ["a2", "a3"],
        expectedB: ["a1", "b1", "b2", "b3"],
      },
      {
        case: "last task out of source",
        title: "a3",
        position: 1,
        expectedA: ["a1", "a2"],
        expectedB: ["b1", "a3", "b2", "b3"],
      },
    ])(
      "moves $title into the other list at $position ($case)",
      async ({ title, position, expectedA, expectedB }) => {
        const { a, b } = await setupTwoLists();
        const taskId = await idOf(a.id, title);

        await moveTask({ taskId, toListId: b.id, position });

        await expectDensePositions(a.id);
        await expectDensePositions(b.id);
        expect(await titles(a.id)).toEqual(expectedA);
        expect(await titles(b.id)).toEqual(expectedB);
        expect(await idOf(b.id, title)).toBe(taskId);
      },
    );

    it("leaves the source list empty when its only task moves out", async () => {
      const solo = await createList("Solo", ["s1"]);
      const b = await createList("B", ["b1", "b2", "b3"]);
      const taskId = await idOf(solo.id, "s1");

      await moveTask({ taskId, toListId: b.id, position: 1 });

      expect(await titles(solo.id)).toEqual([]);
      await expectDensePositions(b.id);
      expect(await titles(b.id)).toEqual(["b1", "s1", "b2", "b3"]);
    });

    it("moves a task into an empty list at position 0", async () => {
      const a = await createList("A", ["a1", "a2", "a3"]);
      const empty = await createList("Empty", []);
      const taskId = await idOf(a.id, "a2");

      await moveTask({ taskId, toListId: empty.id, position: 0 });

      await expectDensePositions(a.id);
      await expectDensePositions(empty.id);
      expect(await titles(a.id)).toEqual(["a1", "a3"]);
      expect(await titles(empty.id)).toEqual(["a2"]);
    });
  });

  describe("moveTask errors", () => {
    it("rejects a position past the end of the same list", async () => {
      const list = await createList("Groceries", INITIAL);
      const taskId = await idOf(list.id, "Milk");

      await expect(moveTask({ taskId, position: 5 })).rejects.toMatchObject({
        extensions: { code: "INVALID_MOVE" },
      });

      await expectDensePositions(list.id);
      expect(await titles(list.id)).toEqual(INITIAL);
    });

    it("rejects a position past the end of another list", async () => {
      const { a, b } = await setupTwoLists();
      const taskId = await idOf(a.id, "a2");

      await expect(
        moveTask({ taskId, toListId: b.id, position: 4 }),
      ).rejects.toMatchObject({
        extensions: { code: "INVALID_MOVE" },
      });

      expect(await titles(a.id)).toEqual(["a1", "a2", "a3"]);
      expect(await titles(b.id)).toEqual(["b1", "b2", "b3"]);
      await expectDensePositions(a.id);
      await expectDensePositions(b.id);
    });

    it("rejects an unknown task", async () => {
      await expect(
        moveTask({ taskId: "does-not-exist", position: 0 }),
      ).rejects.toMatchObject({
        extensions: { code: "NOT_FOUND" },
      });
    });

    it("rejects an unknown destination list and changes nothing", async () => {
      const list = await createList("Groceries", INITIAL);
      const taskId = await idOf(list.id, "Milk");

      await expect(
        moveTask({ taskId, toListId: "does-not-exist", position: 0 }),
      ).rejects.toMatchObject({ extensions: { code: "NOT_FOUND" } });

      await expectDensePositions(list.id);
      expect(await titles(list.id)).toEqual(INITIAL);
    });
  });
});
