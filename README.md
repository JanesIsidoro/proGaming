# CodeQuiz

Real-time multiplayer programming-trivia game (Kahoot-style): a Host screen for the
projector, and Player screens on phones. See
[ESPECIFICACAO_JOGO_PROGRAMACAO_SUPABASE_RENDER.md](./ESPECIFICACAO_JOGO_PROGRAMACAO_SUPABASE_RENDER.md)
for the full product spec.

## Stack

- **Client:** React + Vite + Tailwind (`client/`)
- **Server:** Node + Express + Socket.io (`server/`)
- **Database:** PostgreSQL via Prisma (`server/prisma/schema.prisma`) — Supabase in
  production, Docker locally
- **Shared types:** `shared/types/` — imported by both client and server via the `@shared/*`
  path alias, so the Socket.io event contract is type-checked on both ends

## Local development

Requires Node 20+ and Docker.

```bash
npm install                 # installs both workspaces (client, server)
npm run db:up                # starts local Postgres (docker-compose, host port 5433)
cp server/.env.example server/.env
cp client/.env.example client/.env
npm run db:migrate           # applies Prisma migrations
npm run db:seed              # loads seed-mock.json (~50 questions)
npm run dev                  # runs server (:4000) + client (:5173) together
```

Then open `http://localhost:5173/host` (projector view) and
`http://localhost:5173/join` (player view, or scan the QR code shown on `/host`).

## Tests

```bash
npm test          # runs the server's vitest suite (scoring + game state machine)
```

## Deploying

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the Supabase + Render setup — this repo ships with
`render.yaml` and both `.env.example` files ready to go, but nothing is provisioned yet.

## Generating the full 1500-question bank

`server/scripts/generate-questions.ts` calls the Anthropic API to bulk-generate questions
per the spec's distribution matrix (§7.2). It's not run as part of this build — see
[DEPLOYMENT.md](./DEPLOYMENT.md#4-seed-the-question-bank) for how to run it yourself.
