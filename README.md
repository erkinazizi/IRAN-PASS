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
it. Later snapshots are published from the admin panel. Iran itself is not a destination, so it is
not part of a snapshot.

### Monthly updates

1. On the first day of each Jalali month, `.github/workflows/monthly-sync.yml` calls
   `POST /api/internal/sync`, which creates at most one DRAFT a month. It **never publishes**. To
   turn it on, set `SYNC_TOKEN` in the API's environment. On GitHub, set the repository variable
   `SYNC_URL` and the secret `SYNC_TOKEN`. You can also start the workflow by hand, or run
   `pnpm visa:import`, which always creates a new draft.
2. Review the draft at `/admin/snapshots`. Every country that changed, or that the sources disagree
   on, needs an official source and an admin's confirmation before the draft can be published.
   Also check the countries that are unverified or were last verified more than 60 days ago: no
   change in the source does not mean that the rules have not changed.
3. Publish. The API then calls `REBUILD_WEBHOOK_URL`. Without it, rebuild the website by hand,
   because its prerendered pages only change when it is built again.

How drafts treat published data:

- **Corrections are kept.** A published entry stays the same until the source's own value changes,
  so an import cannot undo an admin's correction.
- **A real change starts again.** It keeps the official source, but drops the notes and the
  verification, because they were about the old rules.
- **Countries do not disappear.** A country missing from the source is kept and flagged.
- **Old drafts cannot be published.** If another snapshot was published after a draft was created,
  discard the draft and sync again.

To create an admin, or change an admin's password, run this in a terminal. It asks for the password,
so the password is not saved in your shell's history:

```bash
pnpm db:migrate
pnpm admin:save you@example.com
```

In development, open the website at `http://localhost:5173`, not `127.0.0.1`, or logging in will not
work. The admin panel needs the web app's server (`pnpm start`), not only static hosting.

### Sponsored slots

Agencies register at `/fa/for-agencies` or `/en/for-agencies` and use `/fa/agency` or `/en/agency`.
Admins use the pages next to the snapshots in `/admin`. Agencies and admins need the web app's
server (`pnpm start`), like the admin panel.

Nothing can be bought until an admin sets these in `/admin/sponsor-settings`:

- **Prices** for each tier, slot type, duration and currency. An empty price is not for sale.
- **Payment instructions** in both languages, for each currency that agencies can pay in.

The country tiers start as in `PLAN.md` section 8.1. They can be changed on the same page.

1. An agency adds its website and license. An admin checks them and verifies the agency. If it
   later changes its public details, license number, logo or license, it is hidden until it is
   verified again.
2. The agency orders slots. Only countries that need a visa, an e-visa or an ETA have any. Unpaid
   orders keep their slots for 72 hours. After that, only orders with a receipt keep them.
3. The agency pays by hand and uploads a receipt. An admin checks that the money has arrived and
   marks the payment as paid, which starts the full period. "Record a refund" never moves money.
4. Visitors see the sponsor, always with its label. A sponsor whose time is over or whose agency is
   suspended disappears at once. Visitors can report agencies to the admins.

Sign-ups need no email confirmation, so the API limits accounts that nobody has checked yet. Up to
`MAX_DAILY_SIGNUPS` new agency accounts a day are allowed in total (default 50). Agencies that are
not verified can store up to `MAX_UNVERIFIED_STORAGE_MB` of logos and licenses together (default
500). When a limit is reached, agencies see a message to try again later. Someone creating many
accounts can still use up the day's sign-ups, so check the agency list if real agencies say they
cannot register.

To add a payment service, implement `PaymentGateway` (`apps/api/src/services/payments/gateway.ts`)
and add it to `DEFAULT_GATEWAYS`.

`.github/workflows/daily-sponsorships.yml` calls `POST /api/internal/sponsorships/daily` every day.
It marks ended slots, cancels overdue orders and emails reminders 7 days before a slot ends. To turn
it on, set the repository variable `SPONSORSHIPS_URL` to the endpoint's full address, and the secret
`SYNC_TOKEN`. Reminders also need `SMTP_URL` and `MAIL_FROM` in the API's environment.

Views and clicks count once a day for each visitor, using a hash with a salt that is deleted after
that day. IP addresses are never saved. Behind a proxy, set `TRUST_PROXY` (see `.env.example`), or
all visitors count as one. The proxy must send both `/api/` and `/go/` to the API, unless the API
has its own address. Uploaded files are in the database, so database backups include them and must
be kept private.

### Monthly video and Telegram post

After publishing a month's changes, start the API and run:

```bash
pnpm video:render
```

It makes a silent 15-second video (1080x1920) in Persian and in English, in `apps/video/out`. Add
`--lang fa` or `--lang en` for one language, `--period 1405-09` for an older month, or `--gif` for
smaller, shareable GIFs. The video shows up to 6 changes, in the order of the changes page, and says
how many more there are. It never uses drafts, and it stops if there are no changes.

The first run downloads the browser that Remotion renders with (about 150 MB). Remotion is free for
individuals and small companies only, so check [its license](https://www.remotion.dev/docs/license)
before using it for a company.

To post on Telegram, copy `apps/video/.env.example` to `apps/video/.env` and fill it in. Then:

```bash
pnpm video:telegram --lang fa --video          # only shows the post
pnpm video:telegram --lang fa --video --send   # posts it in public
```

Without `--video`, it only posts text. It never posts without `--send`, and never tries again by
itself. If there was no answer, check the channel before sending again. Running it twice posts twice.

`pnpm video:studio` opens a preview for editing the video. Other devices on your network can reach
the Studio while it is open, so do not use it on public Wi-Fi.

If you render with made-up data, delete the result: its file name looks like a real month's.

The public endpoints take `?lang=fa|en` (default `fa`) and return 404 until a snapshot is
published:

- `GET /api/visa/current`: every country in the latest published snapshot
- `GET /api/visa/export`: the whole published snapshot in both languages, for website builds
  (no `lang`)
- `GET /api/visa/:iso2`: one country and its sponsors (`UNKNOWN` if the snapshot does not cover it)
- `GET /api/changes` and `GET /api/changes/:period`: monthly changes. A period can be in either
  calendar (`1405-09` or `2026-12`). Further publications in the same month end in `-2`, `-3`, ...
- `GET /api/stats`: the number of countries with each status

After changing `apps/api/src/db/schema.ts`, run `pnpm db:generate` and commit the new migration.

### Web app

The web app calls the API at `http://127.0.0.1:3001` in development. A production build calls its
own origin unless `VITE_API_URL` is set at build time (see `apps/web/.env.example`).

`pnpm build` prerenders the home page, the country list, the monthly changes and a page for every
published country, in both languages. It also creates the sitemap, `robots.txt` and share images, and then checks every
page without JavaScript. It needs the published visa data, so start the API first, or set
`SITE_DATA_SOURCE`. Without data the build fails, because it would remove every country page.
Rebuild after publishing new data. For production, set `VITE_SITE_URL`: until you do, `robots.txt`
keeps search engines out.

To build with made-up data and no API (never deploy this):

```bash
SITE_DATA_SOURCE=test/fixtures/site-data.json pnpm --filter @iran-pass/web build
```

The selected country, view and filter are kept in the URL: `?country=GE&view=list&status=online`.

The map (`world-atlas`) and flags (`country-flag-icons`) are self-hosted copies. After upgrading
either package, run `pnpm --filter @iran-pass/web assets:build` and commit the result. It also
updates the country coordinates, and the points for countries too small to have a shape on the map.

### Checks

API tests need Postgres running. They create and drop their own `iranpass_test_*` databases and
never use `DATABASE_URL`. If your server does not use the `.env.example` credentials and port,
set the `TEST_DATABASE_URL` environment variable (tests do not read `.env`) to a database on it
that a user with the right to create databases can connect to.

The end-to-end test opens the built website in Google Chrome, with its own temporary database. It
never sends real emails. It needs a build with the made-up data (see above):

```bash
pnpm test:e2e
```

Checks (also run in CI): `pnpm i18n:check`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`,
`pnpm test`, `pnpm build`, `pnpm test:e2e`.
