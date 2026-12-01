# IRAN-PASS

Bilingual (Persian / English) map of visa requirements for Iranian passport holders.
See [PLAN.md](PLAN.md) for the full plan and [CLAUDE.md](CLAUDE.md) for the project rules.

## Development

Requires Node.js 22.13+, pnpm 10 and Docker.

```bash
pnpm install
cp .env.example .env
docker compose up -d   # Postgres; add "--profile redis" before "up" for Redis
pnpm db:migrate
pnpm db:seed           # countries; safe to run again
pnpm dev               # web: http://localhost:5173, API: http://localhost:3001/api/health
```

If the `docker compose` plugin is not installed, use `docker-compose` instead.

### Visa data

```bash
pnpm visa:import                 # download the dataset and save it as a new DRAFT snapshot
pnpm visa:publish-first <id>     # publish a reviewed draft; works only for the first snapshot
```

Importing never publishes anything. Review the draft against official sources before publishing
it. Later snapshots will be published from the admin panel (Phase 5). Iran itself is not a
destination, so it is not part of a snapshot.

The public endpoints take `?lang=fa|en` (default `fa`) and return 404 until a snapshot is
published:

- `GET /api/visa/current`: every country in the latest published snapshot
- `GET /api/visa/:iso2`: one country (`UNKNOWN` if the snapshot does not cover it)
- `GET /api/stats`: the number of countries with each status

After changing `apps/api/src/db/schema.ts`, run `pnpm db:generate` and commit the new migration.

### Web app

The web app calls the API at `http://127.0.0.1:3001` in development. A production build calls its
own origin unless `VITE_API_URL` is set at build time (see `apps/web/.env.example`).

The selected country, view and filter are kept in the URL: `?country=GE&view=list&status=online`.

The map (`world-atlas`) and flags (`country-flag-icons`) are self-hosted copies. After upgrading
either package, run `pnpm --filter @iran-pass/web assets:build` and commit the result. It also
updates the points that mark countries too small to have a shape on the map.

### Checks

API tests need Postgres running. They create and drop their own `iranpass_test_*` databases and
never use `DATABASE_URL`. If your server does not use the `.env.example` credentials and port,
set the `TEST_DATABASE_URL` environment variable (tests do not read `.env`) to a database on it
that a user with the right to create databases can connect to.

Checks (also run in CI): `pnpm i18n:check`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`,
`pnpm test`, `pnpm build`.
