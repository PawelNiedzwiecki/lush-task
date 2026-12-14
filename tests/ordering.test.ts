import { describe, expect, it } from "vitest";
import { addTask, deleteTask, moveTask } from "../src/services/tasks";
import { createList, expectDensePositions, idOf, titles } from "./helpers";

const sorted = (items: string[]) => [...items].sort();

describe("ordering under concurrency", () => {
  it("keeps positions dense for concurrent moves within one list", async () => {
    const names = Array.from({ length: 8 }, (_, i) => `t${i}`);
    const list = await createList("Busy", names);
    const ids = await Promise.all(names.map((name) => idOf(list.id, name)));

    await Promise.all(
      ids.map((taskId, i) =>
        moveTask({ taskId, position: (i * 3) % names.length }),
      ),
    );

    await expectDensePositions(list.id);
    expect(sorted(await titles(list.id))).toEqual(sorted(names));
  });

  it("keeps positions dense for concurrent adds", async () => {
    const list = await createList("Busy", []);

    await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        addTask({ listId: list.id, title: `n${i}` }),
      ),
    );

    await expectDensePositions(list.id);
    expect(await titles(list.id)).toHaveLength(8);
  });

  it("does not deadlock when moving across two lists in both directions", async () => {
    const a = await createList("A", ["a1", "a2", "a3"]);
    const b = await createList("B", ["b1", "b2", "b3"]);
    const aIds = await Promise.all(
      ["a1", "a2", "a3"].map((t) => idOf(a.id, t)),
    );
    const bIds = await Promise.all(
      ["b1", "b2", "b3"].map((t) => idOf(b.id, t)),
    );

    await Promise.all([
      ...aIds.map((taskId) =>
        moveTask({ taskId, toListId: b.id, position: 0 }),
      ),
      ...bIds.map((taskId) =>
        moveTask({ taskId, toListId: a.id, position: 0 }),
      ),
    ]);

    await expectDensePositions(a.id);
    await expectDensePositions(b.id);
    expect(sorted(await titles(a.id))).toEqual(["b1", "b2", "b3"]);
    expect(sorted(await titles(b.id))).toEqual(["a1", "a2", "a3"]);
  });
});

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("ordering invariants", () => {
  it("matches an in-memory model after random operations", async () => {
    const rand = mulberry32(12345);
    const pick = (n: number) => Math.floor(rand() * n);

    const initial: [string, string[]][] = [
      ["A", ["a1", "a2", "a3"]],
      ["B", ["b1", "b2"]],
      ["C", []],
    ];
    const ids: string[] = [];
    const model = new Map<string, string[]>();
    for (const [name, items] of initial) {
      const list = await createList(name, items);
      ids.push(list.id);
      model.set(list.id, [...items]);
    }

    let next = 0;
    for (let step = 0; step < 60; step++) {
      const listId = ids[pick(ids.length)]!;
      const tasks = model.get(listId)!;
      const op = pick(3);

      if (op === 0) {
        const title = `new${next++}`;
        await addTask({ listId, title });
        tasks.push(title);
      } else if (op === 1 && tasks.length > 0) {
        const index = pick(tasks.length);
        await deleteTask(await idOf(listId, tasks[index]!));
        tasks.splice(index, 1);
      } else if (op === 2 && tasks.length > 0) {
        const index = pick(tasks.length);
        const title = tasks[index]!;
        const toListId = ids[pick(ids.length)]!;
        const target = model.get(toListId)!;
        const position = pick(
          toListId === listId ? tasks.length : target.length + 1,
        );

        await moveTask({
          taskId: await idOf(listId, title),
          toListId,
          position,
        });
        tasks.splice(index, 1);
        target.splice(position, 0, title);
      }

      for (const id of ids) {
        await expectDensePositions(id);
        expect(await titles(id), `step ${step}, op ${op}`).toEqual(
          model.get(id),
        );
      }
    }
  });
});
