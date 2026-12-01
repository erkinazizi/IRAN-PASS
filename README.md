# IRAN-PASS

Bilingual (Persian / English) map of visa requirements for Iranian passport holders.
See [PLAN.md](PLAN.md) for the full plan and [CLAUDE.md](CLAUDE.md) for the project rules.

## Development

Requires Node.js 22.13+, pnpm 10 and (from Phase 1 on) Docker.

```bash
pnpm install
cp .env.example .env
docker compose up -d   # Postgres; add "--profile redis" before "up" for Redis
pnpm dev               # web: http://localhost:5173, API: http://localhost:3001/api/health
```

Checks (also run in CI): `pnpm i18n:check`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`,
`pnpm test`, `pnpm build`.
