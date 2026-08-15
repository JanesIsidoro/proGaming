# Deploying to Supabase + Render

This app is built and tested locally (Docker Postgres + mock question seed). Nothing has
been deployed yet — follow these steps to provision the real infrastructure.

## 1. Supabase (Postgres)

1. Create a new project at supabase.com.
2. In **Project Settings → Database**, copy two connection strings:
   - **Connection pooling** (Transaction mode, port `6543`) → this is `DATABASE_URL`.
   - **Direct connection** (port `5432`) → this is `DIRECT_URL` (used only for running
     migrations, since PgBouncer's transaction pooling can't run them).
3. Keep both handy for step 3.

## 2. Push the schema

From `server/`, with `DATABASE_URL`/`DIRECT_URL` in your shell pointed at Supabase:

```bash
npx prisma migrate deploy
```

This applies the migrations already committed in `server/prisma/migrations/`.

## 3. Render — Blueprint deploy

1. Push this repo to GitHub/GitLab.
2. In the Render dashboard, choose **New → Blueprint** and point it at the repo — it will
   read `render.yaml` and create both services:
   - `codequiz-backend` (Node Web Service, `server/`)
   - `codequiz-frontend` (Static Site, `client/`)
3. Set the secrets Render can't infer (marked `sync: false` in `render.yaml`) on the
   **codequiz-backend** service:
   - `DATABASE_URL` — the Supabase pooled connection string from step 1
   - `DIRECT_URL` — the Supabase direct connection string from step 1
   - `ANTHROPIC_API_KEY` — only needed if you'll run `npm run generate-questions` from a
     Render shell; safe to leave blank otherwise
4. Once both services are live, update:
   - `codequiz-backend`'s `CORS_ORIGINS` env var to the actual frontend URL Render assigned
   - `codequiz-frontend`'s `VITE_BACKEND_URL` env var to the actual backend URL Render
     assigned, then trigger a manual redeploy of the static site (Vite bakes env vars in at
     build time, so this can't be a runtime-only change)

## 4. Seed the question bank

The repo ships with `seed-mock.json` (~50 questions) for local development. For production,
run the full generator against Anthropic's API once you have a key:

```bash
cd server
ANTHROPIC_API_KEY=sk-... npm run generate-questions
```

This batches requests (25–50 questions each) against the distribution matrix in the product
spec (§7.2) and writes directly to whatever `DATABASE_URL` is set in your environment — point
it at Supabase before running. Expect real API spend; the script logs progress per batch.

Alternatively, seed Supabase with the same mock set used locally:

```bash
cd server
DATABASE_URL="<supabase-pooled-url>" DIRECT_URL="<supabase-direct-url>" npx prisma db seed
```

## 5. Smoke test

- Open the frontend URL, create a room on `/host`, and join from a phone on `/join`.
- The first request after idle may take up to ~50s (Render free-tier cold start) — the
  client shows a "Conectando ao servidor..." banner during this window (spec §10.2).
