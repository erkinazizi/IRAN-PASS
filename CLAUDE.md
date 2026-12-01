# CLAUDE.md — IRAN-PASS

Bilingual Persian (RTL) + English (LTR) website showing which countries Iranian passport holders can visit visa-free, with e-visa, or with a visa required, updated monthly. Monetized by visa agencies buying sponsored slots on visa-required / e-visa countries.

**PLAN.md is the source of truth.** Read it before every task and implement only the phase you are asked for.

## Rules
- Git: commit locally with clear messages. **Never `git push`** and never push or deploy with any account other than the owner's — the owner pushes himself.
- Monorepo: pnpm workspaces (`apps/web`, `apps/api`, `apps/video`, `packages/shared`). Shared types, zod schemas, the `VisaStatus` enum and `visa-colors.ts` live in `packages/shared` only.
- Bilingual (PLAN.md §7.5): routes under `/fa` and `/en`; `<html lang dir>` switches (fa→rtl, en→ltr). Only Tailwind logical properties (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`) — never `ml-`/`mr-`/`left-`/`right-`. Persian digits + Jalali dates in fa, Latin digits + Gregorian dates in en. Every UI string goes through i18next; keys in `fa.json` and `en.json` must match. DB text fields come in `*Fa`/`*En` pairs; never show Persian text on an English page as a fallback.
- Self-host fonts (Vazirmatn, Inter) and GeoJSON; no runtime calls to Google Fonts or external CDNs.
- Visa colors: VISA_FREE green, VISA_ON_ARRIVAL light green, E_VISA/ETA blue, VISA_REQUIRED red, NO_ADMISSION dark gray, UNKNOWN gray. Never hardcode colors outside `visa-colors.ts`. Pair color with an icon/pattern for color-blind users.
- Visa data is never auto-published. Sync jobs only create DRAFT snapshots; an admin publishes.
- Sponsored content must always show the "حامی" / "Sponsored" label and use `rel="sponsored noopener"` via `/go/:id`.
- No raw IP addresses stored; use daily salted hashes for dedupe.
- Animation: Motion for React (UI), three.js via react-globe.gl (globe, lazy-loaded), anime.js v4 (counters, SVG strokes), Lottie (lazy). Respect `prefers-reduced-motion`. Do not add other animation libraries without asking.
- Validate all API input with zod. Rate-limit public and auth endpoints.
- Before finishing a task: run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and report results.
