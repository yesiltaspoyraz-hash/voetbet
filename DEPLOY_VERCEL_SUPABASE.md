VoetBet — Deploy to Vercel + Supabase (concise steps)

1) Create Supabase project
- Go to https://app.supabase.com and create a new project (free tier).
- Note the `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (or `SERVICE_KEY`).

2) Apply database schema
- In Supabase SQL editor or via psql, run the SQL in `server/migrations/001_schema.sql`.

3) Seed initial data
- Locally: install deps: `npm install @supabase/supabase-js`
- Run locally (example):
  - `npm install`
  - `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx ts-node scripts/seed-supabase.ts`
- This creates an `admin` user (password `admin`) and default match/markets/outcomes.

4) Prepare server for production
- The app currently uses an in-memory `MemStorage`. For production you must replace `server/storage.ts` with a Postgres-backed implementation that uses Supabase or a `DATABASE_URL`.
- Option A (recommended): Implement a `server/storage.supabase.ts` that implements the same `IStorage` interface and uses `@supabase/supabase-js` to read/write rows.
- Option B: Port API routes into Vercel Serverless functions (`/api/*`) and use Supabase client inside each function.

Note: I added a Supabase-backed adapter into `server/storage.ts` that will be used automatically when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_KEY`) are set. You can keep current routes as-is; the storage layer will persist to Supabase.

5) Vercel configuration
- Create a GitHub repo and push your project.
- In Vercel, create a new project from the repo.
- In Vercel project Settings -> Environment Variables, set:
  - `SUPABASE_URL` = your Supabase URL
  - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase service role key (for server runtime you can use a service key; do not expose this to client code)
  - `SUPABASE_ANON_KEY` = your anon key (only used client-side if needed)
  - `ALLOWED_ORIGINS` = your Vercel URL if you use CORS checks.
  - `PORT` not required for serverless; if deploying an Express server (not recommended on Vercel), use another host.

Note: I added a `vercel.json` and a `vercel-build` script. Vercel will run `npm run vercel-build` to build the client and will deploy `api/index.ts` as a serverless function.

6) Deployment options
- Serverless (Vercel recommended): Move `server/routes.ts` endpoints into `api/` functions or create an Express handler wrapped for serverless (e.g., using `vercel` adapter). Use Supabase client to persist state.
- Dedicated server: Use a host that supports long-running Node processes (Fly, Railway, Render) and run the existing Express server (replace MemStorage with Postgres storage). Use `node server/index.js` or `npm start`.

7) Post-deploy checklist
- Run seed script against production DB once.
- Verify admin login (`admin`/`admin`) and approve a test deposit to ensure balances update.
- Ensure env vars are secure (don't expose service role key in client code).

Quick local run to verify Supabase adapter (after setting env vars):
```bash
npm install
# set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your shell or .env
npx ts-node scripts/seed-supabase.ts
npm run dev
```

If you want, I can:
- Implement the Supabase-backed `IStorage` (server-side) and a migration-ready data layer.
- Or port the API to Vercel serverless functions and wire Supabase client calls.

Tell me which option you prefer and I will implement the code changes.
