import { createServer } from 'node:http';
import { createYoga } from 'graphql-yoga';
import { builder } from './builder';

import './schema/types';

builder.queryType({
  fields: (t) => ({ health: t.string({ resolve: () => 'ok' }) }),
});

createServer(createYoga({ schema: builder.toSchema() })).listen(4000, () =>
  console.log('http://localhost:4000/graphql'),
);