# Lush

GraphQL API built with Yoga, Pothos and Prisma on PostgreSQL.

## Setup

Requirements: Node.js and Docker.

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create your env file:

   ```sh
   cp .env.example .env
   ```

   The default `DATABASE_URL` matches the database in `docker-compose.yml`.

3. Start PostgreSQL:

   ```sh
   docker compose up -d
   ```

   I used colima to start VM for the Docker by

   ```sh
   colima start
   ```

4. Generate the Prisma client and Pothos types (output goes to `generated/`, which is gitignored):

   ```sh
   npx prisma generate --config prisma7.config.ts
   ```

5. Apply migrations:

   ```sh
   npx prisma migrate dev --config prisma7.config.ts
   ```

6. Start the dev server:

   ```sh
   npm run dev
   ```

   The GraphQL endpoint is at <http://localhost:4000/graphql>. Test it with:

   ```graphql
   { health }
   ```

## Scripts

| Command             | What it does                       |
| ------------------- | ---------------------------------- |
| `npm run dev`       | Run the server with file watching  |
| `npm run typecheck` | Type-check without emitting files  |
| `npm test`          | Run tests with Vitest              |
