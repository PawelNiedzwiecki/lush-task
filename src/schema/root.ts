import { builder } from "../builder";

builder.queryType({});
builder.mutationType({});

builder.queryField("health", (t) =>
  t.string({
    description: 'Live check. Always should return "ok".',
    resolve: () => "ok",
  }),
);
