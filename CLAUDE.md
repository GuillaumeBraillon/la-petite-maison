# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"La Petite Maison": a French-language React 18 + TypeScript (strict) + Tailwind PWA for managing rentals of a family holiday house. Supabase provides Postgres, Auth (Google OAuth + email/password), Storage and Edge Functions. The app is hosted on Vercel, which serves it as a single-page app (SPA rewrite in `vercel.json`). All UI text, code comments, commit messages, `CHANGELOG.md` and `WHATS_NEW.md` are written in French. Keep it that way.

`.github/copilot-instructions.md` is the most detailed spec of conventions, the role/permission matrix, push-notification architecture and release workflow. Read it before non-trivial changes. The architecture tree in `README.md` is outdated.

## Commands

```bash
npm run dev            # Vite dev server on http://localhost:5173 (needs .env, see .env.example)
npm run build          # tsc && vite build
npm run tsc            # type-check only
npm run lint           # eslint, --max-warnings 0
npm test               # vitest run (all *.test.ts under src/)
npx vitest run src/services/financialCalculations.test.ts -t "cumulé"  # one file / one test by name
npm run test:watch     # vitest in watch mode
npm run test:rls       # RLS policy tests on a throwaway local Postgres 17 (no production access)
npm run local:start    # local Supabase in Docker (fake data), then: npm run dev:local
npm run format:check   # prettier check (printWidth 160, double quotes)
npm run fix            # format + lint:fix + tsc (what the pre-commit hook runs)
npm run supabase:check # verify the local folder is linked to the prod Supabase project
npm run supabase:migrations  # check link, then list remote migrations
npm run supabase:push:dry    # check link, then preview pending migrations on production (read-only)
npm run supabase:push        # check link, then apply pending migrations to production (asks for confirmation)
npm run supabase:deploy -- send-push  # check link, then deploy one Edge Function to production (no name = all of them)
```

Tests use Vitest (config in `vite.config.ts`, Node environment, `TZ=Europe/Paris`). Pure logic (calculations, permissions, mappers, form helpers, `apiCrud` with a mocked Supabase client in `apiCrud.test.ts`) is tested in `*.test.ts` files under Node. Components and hooks are tested in `*.test.tsx` files with React Testing Library and jsdom: such a file starts with `// @vitest-environment jsdom`, and `src/test/renderWithProviders.tsx` (`TestAppProviders`) supplies the error, toast and app-data contexts (see `useRentalModals.test.tsx`). Test files sit next to the code; data builders live in `src/test/factories.ts`; `src/test/setup.ts` unmounts rendered components after each test. CI (`.github/workflows/ci.yml`) runs `format:check`, `tsc`, `lint`, `npm test` and `vite build` on Node 22. All five must pass.

Database access rules (RLS) are tested in SQL by `npm run test:rls` (`scripts/test-rls.sh`). The script creates a throwaway Postgres 17 cluster, using `PG_BIN` or Homebrew's `postgresql@17`, and loads the following in order:

1. `supabase/tests/rls/00_supabase_stubs.sql`, which fakes the parts of Supabase the schema needs: roles, `auth.uid()` / `auth.jwt()` read from `request.jwt.claims`, and `storage`;
2. `supabase/schema.sql`, then any migration newer than the « Dernière migration incluse » line of its header (update that line when regenerating the snapshot);
3. `10_helpers_and_fixtures.sql`, which holds the test members and rentals plus the `tests.login`, `tests.check`, `tests.affected` and `tests.denied` helpers;
4. every other `*.sql` file in that folder, in order. Each scenario runs in its own `begin … rollback`.

The `rls-tests.yml` workflow runs the same script in the `postgres:17` image. It is separate from CI, so a failure blocks neither deploy nor release. Add or adjust a scenario whenever a policy changes; pending migrations are tested on top of `schema.sql`, which is regenerated once they are applied.

## Commits and releases

- Local git hooks matter. They are versioned in `.githooks/` (enable with `npm run hooks:install`, i.e. `core.hooksPath`); otherwise the copies in `.git/hooks/` run. The pre-commit hook runs `npm run fix` and then **`git add -A`**, so every file in the working tree gets staged into the commit. Keep unrelated files out of the tree before committing.
- The version comes from the top `## [X.Y.Z]` entry of `CHANGELOG.md`. The pre-commit hook copies it into `package.json`, so never edit the version in `package.json` by hand.
- Each new `CHANGELOG.md` entry (technical) needs a matching `WHATS_NEW.md` entry (plain, user-facing French) with the same version number, or the pre-commit hook aborts the commit. The in-app "Nouveautés" modal (`useWhatsNew` + `whatsNewParser`) reads `WHATS_NEW.md?raw` and compares it with the `package.json` version.
- A version with nothing visible for users is a **technical version**: its `WHATS_NEW.md` entry has no bullet, only the line `_Version technique : rien ne change pour vous._` (`TECHNICAL_RELEASE_NOTE` in `services/releaseNotes.ts`). The "Nouveautés" modal and history skip it, and no update notification is sent for it.
- A post-commit hook creates a local tag `vX.Y.Z`. On push to `main`, `ci.yml` runs and calls the `notify-deploy` Edge Function at most once per push, and only if at least one version pushed since `github.event.before` has user-facing notes (`scripts/should-notify-deploy.ts`, run by Node 22 without a build step). Once CI is green, `release.yml` (`workflow_run`) creates a GitHub release for every CHANGELOG version that has no release yet: on the tag if it was already pushed, otherwise on a new tag at the commit that added that version. GitHub refuses (403) to let the Actions token tag a commit whose `.github/workflows/` differ from `main`; the script then falls back to the CI commit. Pushing the local tags (`git push origin --tags`) keeps them on the right commits.

## Architecture

**Data flow.** `components/app/AppShell.tsx` loads the current member, all `members` and all `rentals` once through `services/api.ts` (`hooks/useAppData.ts`) and shares them through `contexts/AppDataContext.tsx`; pages and hooks read them with `useAppDataContext()` (its `currentMember` is the impersonated member in dev debug mode). After a rental mutation, `useRentalModals` replaces the returned row with `saveRentalLocally` / `removeRentalLocally` instead of reloading everything; other mutations (members) call `refresh()`. There is no router library: the view is a state value (`AppView`, `hooks/useAppNavigation.ts`). Deep links like `?view=rentals&status=pending` (used in emails) are parsed by `utils/deepLink.ts`. The finance domain is the exception: `FinancialsPage` is lazy-loaded and fetches its own data through `hooks/useFinancials.ts`.

**Service layer (`src/services/`).**

- `api.ts` holds reads only, and `apiCrud.ts` holds creates, updates and deletes.
- DB rows (`dbTypes.ts`, snake_case) are converted to app types (`types.ts`, camelCase) **only** in `apiMappers.ts`. Never convert fields inline.
- `apiCrud.ts` triggers notifications as fire-and-forget calls (`void notifyX(...)` from `rentalNotifications.ts`), which never block the CRUD path. Pass the previous status as the third argument of `updateRental(id, updates, previousStatus)` to avoid sending a notification when the status did not change.
- Notification calls go through `pushService.ts`, which invokes the `send-push` Edge Function, and `emailService.ts`, which invokes `send-email`. Both use `supabase.functions.invoke`.
- User-facing text for toasts, push messages and emails is centralized in `messageCatalog.ts` and `emailTemplates.ts`. Rental status labels and colors live in `rentalStatus.ts`. The rental notification texts (`PUSH_MESSAGES.rental`, `emailTemplates.ts`, `rentalMessageBuilder.ts`, `calendarEvent.ts`) and their date/amount helpers (`formatDate`, `getDurationDays`, `getRentalAmountDue`… in `rentalUtils.ts` / `parisDate.ts`) actually live in `supabase/functions/_shared/` and are re-exported from `src/`, so the Edge Functions write the same messages: edit them there.
- Money math works in integer cents (`toCents` / `fromCents` in `financialCalculations.ts`).
- Rental income belongs to the year (and month) of the stay, not of the payment (ROADMAP FIN-07): `utils/rentalBudget.ts` splits a stay spanning two years by nights. `financial_transactions` keeps the full payment at its real date; the split is computed in the front end only.
- A stay is paid per night. Nights are Paris calendar days between arrival and departure, ignoring the time of day (`getDurationDays` / `getParisDayOffset` in `rentalUtils.ts`). The SQL function `auto_rental_price` must apply the same rule, because RLS compares restricted members' prices to it; a parity test guards this. Planned vs actual dates are also compared by day (`hasActualDatesChanged`).
- Use `logger.ts` instead of `console.*`. Its `debug` output is enabled in production with `VITE_ENABLE_DEBUG_LOGS=true`.

**Auth and permissions.** Sign-in is two-step. On first sign-in a `members` row is created with `is_allowed=false`, and an admin must authorize the member (`useAuthorization`). The roles are `admin`, `owner` (with an `isEditor` flag, shown as "Validateur") and `sub_member`. All UI permission logic goes through `services/permissions.ts`: `getPermissions`, `getRentalActionPermissions`, `isRentalInMemberScope` and `canCreateInlineSubMember`. Nav items are gated by `requiredRoles` in `components/app/navItems.tsx` (`canAccessView`). Supabase RLS policies enforce the same rules server-side, so a permission change usually needs both a UI change and an SQL change. In dev mode, an admin can impersonate another member (`DebugImpersonationBanner`, localStorage key `debug_impersonation_member_id`) to test other roles.

**Errors and feedback.** Use `ToastContext` (`showToast`) for non-blocking success or failure of an action. Use `ErrorContext` (`setError`, usually with `buildAppError` from `appError.ts`) for errors that must stay visible. Never show a toast from `api.ts` or `apiCrud.ts`. Use `ConfirmDialog` for destructive actions, never `window.confirm`.

**Supabase.**

- There is a single hosted Supabase project, `prod`. Production is the source of truth. `npm run dev` points at it.
- For testing without touching production, a local Supabase stack runs in Docker (OrbStack). It is configured in `dev-local/supabase/config.jsonc`, a folder separate from `supabase/`, so the production commands never see it.
  - `npm run local:start` / `local:reset` / `local:status` (`scripts/local-supabase.sh`) build the database by replaying a copy of `supabase/migrations/` (the baseline, then later migrations), then load fake data from `dev-local/supabase/seeds/10_demo_data.sql`. The demo accounts are `*@local.test` with the password `motdepasse`.
  - `npm run dev:local` (`vite --mode localdb`) runs the app against that stack through `.env.localdb`, which is generated by the script.
  - The local stack has no Edge Functions, so nothing can be sent from it.
  - Use it to try a change in the app, or a new migration (`local:reset`), before production.
- `supabase/schema.sql` is a **snapshot of production** (`supabase db dump --remote`, schema only) plus a hand-built Storage section at the end. Read it to know the real tables, functions, triggers and RLS policies. Never execute it, on production or on a new database: it would not remove Supabase's default grants. Databases are built from migrations. Regenerate it after each migration; its header explains how to do that without Docker.
- Schema changes go in a **new** `supabase/migrations/<timestamp>_<name>.sql`, previewed with `npm run supabase:push:dry` and applied with `npm run supabase:push`. Both run `supabase db push --remote`, because CLI v3 targets the local Docker stack without `--remote`. `20261215000000_baseline.sql` (ROADMAP DB-01) recreates the whole production database as of 2026-12-10, including grants: it suspends Supabase's default grants while it creates objects. Never edit it. It holds the schema only: reference rows (system financial categories, the `public_page` row) come from `20261216000000_reference_data.sql`, which does nothing on production. The 22 older migrations are archived in `supabase/migrations-archive/` and are no longer run.
- Commands that change production (`db push`, `migration repair`, `functions deploy`, `secrets set`) need explicit user approval. Read-only checks are fine: `npm run supabase:check`, `npm run supabase:migrations`, `npm run supabase:push:dry`, `supabase functions list`, `supabase functions download --use-api`.
- Docker (OrbStack) is now installed, but the established way to run `supabase db dump` still works without it. Use `--dry-run` and execute the generated script with `PATH=/opt/homebrew/opt/libpq/bin:$PATH`, because the default `pg_dump` is 15 and the server is Postgres 17. If `docker` or its socket is not found, the OrbStack socket is `~/.orbstack/run/docker.sock` (`scripts/local-supabase.sh` sets `DOCKER_HOST` itself).
- All Edge Functions are versioned in `supabase/functions/<name>/index.ts` and run on Deno. Deploy one with `npm run supabase:deploy -- <name>` (checks the link first; `verify_jwt = false` comes from `supabase/config.toml`). They are all deployed with `verify_jwt: false`, so each function must authenticate its caller itself.
- The `inactive-login-reminder.yml` workflow calls the `inactive-login-reminder` function on a daily cron. Its rules and email text are in `_shared/inactiveReminder.ts`. The GitHub repository is public, and so are its Actions logs: functions called by a workflow must never return emails or names.
- Server-side notifications are being prepared (ROADMAP NOTIF-01). A trigger writes every rental event to `notification_outbox`, which only the service role can read. The `process-notification-outbox` function, called hourly by `notification-outbox.yml`, computes recipients with `supabase/functions/_shared/rentalNotificationPlan.ts` and the message of each delivery with `rentalNotificationContent.ts`, and stores them in `notification_outbox.result`. The `NOTIFICATION_OUTBOX_MODE` secret decides what is sent (`notificationDispatch.ts`): `dry_run` (default, and any unknown value) sends nothing, `test` sends everything to the single member `NOTIFICATION_OUTBOX_TEST_EMAIL`, `live` sends for real. The browser still sends all notifications, so `live` must only be enabled together with an app version that no longer does. `_shared/` files import only each other (relative `.ts` imports, no npm or URL import) and are shared with Vitest; `rentalNotificationPlan.parity.test.ts` checks, character for character, that the server's recipients and messages match what the browser sends. If you change who gets notified or the message order/branching in `rentalNotifications.ts` or `emailNotifications.ts`, change the plan or the content builder too.
- `ROADMAP.md` tracks the audit findings and the prioritized backlog. Cite its IDs (e.g. `SEC-01`) in commits and changelog entries, and tick items there when fixed.

**Security headers.** `vercel.json` sends an enforced `Content-Security-Policy` (ROADMAP SEC-02), plus `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`. Violations are posted to the `csp-report` Edge Function and read with `supabase logs --remote --service functions --search csp-violation` (logs are kept for about one day). Any new external host (API, image, script, font) must be added to the matching CSP directive, or the browser blocks it in production. `npm run dev` does not send these headers, so the problem does not show up locally. No inline `<script>` or `<style>`.

**PWA.** `public/sw.js` (registered in `main.tsx`) handles `push` and `notificationclick` only (no `fetch` handler, no cache). New deploys are detected in the page: the build emits `/version.json` (`vite.config.ts`), `useAppUpdate` compares it with `__APP_BUILD_ID__` and `AppUpdateBanner` offers a reload. It also posts a `user-notifications-updated` message to open tabs so they refresh their notification state.

## Code conventions

- Never define a React component inside another component's body ("Atomic Design" rule). Extract it to its own file, using `components/ui/` for reusable atoms and molecules.
- Use arrow-function `const` components with explicitly typed props.
- Do not use `any`; use `unknown` instead. Unused args must be prefixed with `_` (ESLint rule).
- `types.ts` is the single source of truth for app (domain) types. Props of components and pages live in `componentProps.ts`.
- Use Tailwind classes. Avoid inline styles.
