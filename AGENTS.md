# HULK TEAM - FC UTM Timetable & Analytics

Mobile-first React SPA plus an Express API, backed by PostgreSQL.

## Run locally

```bash
pnpm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
pnpm run dev                # API on http://127.0.0.1:4000, app on http://localhost:5173
```

Without `DATABASE_URL`, the API uses PGlite (PostgreSQL inside Node, stored in `database/.pglite`) and creates and seeds the tables on first start. With `DATABASE_URL` (for example Neon) it uses that database.

## Project structure

- `src/` - React app (`pages/` = SPA UI, `controllers/` + `utils/` = SPA Controller, `components/charts` = Google Charts)
- `server/src/` - Express API (`routes/`, `services/ttmsProxy.ts`, `repositories/`, `db/`)
- `api/index.ts` - Vercel serverless entry for the same Express app
- `database/schema.postgres.sql`, `database/seed.postgres.sql` - the 7 SRS tables and seed data

## Commands

- `pnpm run dev` - API and Vite together
- `pnpm run typecheck` - TypeScript for app and server
- `pnpm test` - Vitest
- `pnpm run build` - production build (`dist/` + `server/dist/`)
- `pnpm run db:seed` - create tables and seed the database in `DATABASE_URL` (add `--reset` to rebuild)

## Styling

Tailwind CSS v4 through `@tailwindcss/vite`; global CSS and design tokens live in `src/index.css`. Use British English in all UI text.
