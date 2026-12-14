# Task List API

GraphQL API for task lists and tasks, built for the Lush backend take-home.

Stack: Node 24, TypeScript, GraphQL Yoga, Pothos (Prisma plugin), Prisma 7,
PostgreSQL, Zod, Vitest, Biome.

## Setup

Requires Node 24, npm and Docker.

```bash
cp .env.example .env
docker compose up -d          # PostgreSQL 17 on localhost:5432
npm install                   # also installs the git hook (see below)
npx prisma migrate deploy
npx prisma generate
npm run db:seed               # optional: sample lists and tasks
npm run dev                   # http://localhost:4000/graphql
```

After any schema change run `npx prisma generate`. Prisma 7 does not do it
after `migrate dev`.

### Tests

Tests are integration tests against a real database, `lush_test`, and refuse to
run against any other database.

```bash
docker compose exec db psql -U lush -d postgres -c 'CREATE DATABASE lush_test;'
npm run db:test:migrate
npm test
```

### Other commands

- `npm run tsc` type-check
- `npm run fix` find and format with Biome
- `npm install` sets `core.hooksPath` to `.githooks`, so each commit runs Biome
  on the staged files.

## Decisions

### Ordering
Every task has a `position` in its list, starting at 0 with no gaps. When I add,
delete or move a task, I update the positions of the other tasks in the same
transaction, so the list is always 0 to n-1. New tasks go to the end.

For concurrent requests I lock the list. At the start of each write I increase
a `revision` number on the `TaskList` row. Postgres keeps that row locked until
the transaction ends, so two writes on the same list wait for each other. A move
between two lists locks both, always in the same order (sorted by id), so they
can't block each other forever. After getting the lock I read the task again,
because it could have been moved to another list while I waited. If that
happened I try again, up to 3 times, and then return `CONFLICT`.

So concurrent moves on one list run one after the other. The second one uses the
list as the first one left it, so the task can end up somewhere different from
what the client expected.

A move updates many rows, up to the size of the list. I also did not add a
unique constraint on `(listId, position)`, because the shifting would break it
for a moment. The lock and the tests keep the positions correct, not the
database.

If the position is outside the list, `moveTask` returns `INVALID_MOVE` and
changes nothing. I don't move the task to the nearest valid place instead,
because an out-of-range position usually means the client has an old copy of
the list, and an error tells it so. The valid positions are `0` to `n-1` when
moving inside the same list, and `0` to `n` when moving to another list, because
the task can also go at the end.

### Pagination
`tasks(listId, completed, first, after)` returns the tasks of one list in list
order. `first` is 20 by default and the maximum is 100. If someone asks for more
than 100, I return `BAD_USER_INPUT` and don't cut it down to 100. If `completed`,
`first` or `after` is `null`, I treat it as if it was not sent. There is no
`hasNextPage`. If a page has fewer tasks than `first`, there is nothing more to
read.

The cursor is the id of the last task the client got. I look up where that task
is now and return the tasks after it. If the list changes between two pages:
- A task added at the end shows up on a later page.
- If the cursor task was deleted, I return `INVALID_CURSOR` and the client has
  to start again from the first page.
- If a task is moved from before the cursor to after it, the client can get it
  twice. If it is moved the other way, the client can miss it.
- Tasks deleted or moved before the cursor don't change the next page.

`TaskList.tasks` only returns the first page, and it takes `completed` and
`first`. I built it with `t.relation`, so loading many lists doesn't run a
separate query for each list. `tests/queryCount.test.ts` checks that the number
of queries stays the same when there are more lists.

### Deleting a list
`deleteTaskList` deletes the list and all its tasks (database cascade) and returns the
deleted list. Deleting a task closes the gap in its list.

### Errors
When something goes wrong, I return a GraphQL error with a `code` in
`extensions`. The codes are `NOT_FOUND`, `BAD_USER_INPUT` (invalid input, with
the list of problems), `CONFLICT`, `INVALID_MOVE` and `INVALID_CURSOR`. Yoga
hides the message of any other error, so I throw my own error for every case I
expect. If an id doesn't exist, I return `NOT_FOUND` and not `null`. That way
the client can tell "this doesn't exist" from "this is empty".

Additionally, `updateTask` only changes the fields that are sent, and at least one of `title`
or `completed` is required. Sending `null` for one of them is an error. A task
can only change position with `moveTask`.

## What I tested and why

All my tests are integration tests. They run against a real PostgreSQL database
(`lush_test`), and the setup refuses to run against any other database. The
database is emptied before every test.

I chose this because the risky part of `moveTask` is not a calculation I could
check on its own. It is the SQL that shifts positions, the transaction, and the
list lock. If I mocked the database, a test could pass while the real order was
wrong. Locking can only be tested on a real database anyway, because a mock has
no transactions or row locks. Most tests call the service functions directly,
because the GraphQL layer only validates the input and calls them. The N+1 test
is the exception: it sends a real GraphQL query through Yoga, because that is
where the extra queries would come from.

What I covered:
- `moveTask` inside one list: down, up, to the start, to the end, swapping
  neighbours, and moving to the same position.
- `moveTask` between lists: into the start, middle and end, out of the first and
  last place, out of a list with one task, and into an empty list.
- `moveTask` errors: position out of range in both cases, unknown task, unknown
  list. After a failed move, both lists are unchanged.
- Concurrency: several moves or adds on the same list at once, and moves in both
  directions between two lists at once, to check there is no deadlock.
- A random run of adds, deletes and moves. I do each one on the database and on
  a simple array of titles, and after every step I check that both give the same
  order. The random numbers use a fixed seed, so a failure can be repeated.
- In every test I check that positions are `0..n-1` with no gaps, because that
  is the rule that must always hold.
- The number of queries for `taskLists { tasks }` stays the same with 2 or 20
  lists.

What I did not cover: the `tasks` query and its pagination, `addTaskList`,
`updateTask`, `deleteTaskList`, `NOT_FOUND` for unknown ids, and input
validation. `addTask` and `deleteTask` are only tested through the ordering
tests, which check that positions stay correct. I checked the rest by hand with
the seed data. I spent my time on `moveTask` because that is where the order can
break.

## With more time
- Limit query depth. The schema is cyclic (`TaskList.tasks` and `Task.list`), so
  a client can nest a query as deep as it wants.
- Better pagination: a `pageInfo` with `hasNextPage`, and a cursor that also
  stores the last position. Today, if the cursor task is deleted the client has
  to start again, and if it moves the next page can skip or repeat tasks.
- Paginate `taskLists`. It returns all lists now.
- Tests for pagination, input validation and `NOT_FOUND` on `task`,
  `updateTask`, `deleteTask` and `deleteTaskList`. I checked those by hand.
- Map more database errors. Only "record not found" becomes my own error now.
- Fractional indexes, so a move updates one row and not every task in between.
- A deferrable unique constraint on `(listId, position)`, so the database also
  rejects duplicate positions.
- Typed errors with Neverthrow in the services.
- Improve pre-commit git hook with adding test runner and adding github actions to run tests on PR and master
- A `completeAllTasks` mutation.

## AI usage

I used Claude Code as an agent, in the terminal and the desktop app. I did not
use AI autocomplete in the editor.

What AI did:
- Scaffolding of config files: Biome, TypeScript, `.gitignore` and the configs
  for the other tools.
- The folder structure. The agent read the Prisma, Pothos and Yoga
  documentation and suggested how to split the project, and I went with that.
- Checking that I use Prisma and Pothos correctly. When I was not sure about an
  API, I asked the agent to compare my code with the official docs.
- The tests in `tests/ordering.test.ts`: concurrent moves and adds, and the
  random run of adds, deletes and moves. I read them line by line, checked
  that the in-memory model moves tasks the same way my `moveTask` should
  (including the valid position ranges), and ran them against my code.
- Parts of this README: most of the setup section, and rephrasing some of my
  sentences to make them clearer.
- A final review of the submission against the task description. The agent ran
  the type check, Biome, the tests and some GraphQL requests, and listed what
  was missing.

What I wrote by hand: the data model, the resolvers, the services, the locking,
the error handling, the validation and the `moveTask` tests. The README
decisions are mine, with AI only rephrasing them.

How I checked the AI parts: I read every generated file before I committed it,
ran the tests, and changed what did not match how I wanted the project to work.

I did not add a `CLAUDE.md` or `AGENTS.md`, because I did not use AI to write
the application logic. I also think these files should stay very small. The
agent reads them in every session, so each line adds to token usage, and I
only add something when the agent keeps getting it wrong without it.