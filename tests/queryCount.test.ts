import { createYoga } from "graphql-yoga";
import { describe, expect, it } from "vitest";
import { builder } from "../src/builder";
import { prisma } from "../src/db";
import "../src/schema";
import { createList } from "./helpers";

const yoga = createYoga({ schema: builder.toSchema() });
let queries = 0;
prisma.$on("query", () => {
  queries++;
});

async function countQueries(): Promise<number> {
  queries = 0;
  const res = await yoga.fetch("http://localhost/graphql", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query: "{ taskLists { id title tasks(first: 5) { id title } } }",
    }),
  });
  const body = (await res.json()) as { errors?: unknown };
  expect(body.errors).toBeUndefined();
  return queries;
}

describe("N+1", () => {
  it("uses the same number of queries for 2 lists and 20 lists", async () => {
    await createList("L0", ["x", "y"]);
    await createList("L1", ["x", "y"]);
    await countQueries(); // warm-up: keep any first-request queries out of `small`
    const small = await countQueries();

    for (let i = 2; i < 20; i++) await createList(`L${i}`, ["x", "y"]);
    const large = await countQueries();

    console.log({ small, large });
    expect(large).toBe(small);
  });
});
