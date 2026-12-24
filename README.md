# SEO Agents

A web app that runs a team of SEO agents for every website you manage. They analyse, recommend, create content and images, and hand off approved work to your tech team.

This is **Phase 1: the foundation**. The dashboard runs a rules-based SEO profile audit. Scheduled agents are still planned.

| Area | What works now |
|---|---|
| Accounts | First-run owner setup, sign in/out, three roles: **Owner**, **Content reviewer**, **Tech team** |
| Websites | Add several websites and switch between them from the top bar. Each has its own profile and connections |
| Site types | Local, E-commerce, International, Publisher, Programmatic. **Combine them freely**: Local + E-commerce adds a hybrid section |
| Site Profile tab | 12 sections your team fills in (business, offer, audience, brand, proof, E-E-A-T authors, facts ledger, SEO inputs, local locations, shop, hybrid, tech handoff), with a completeness score |
| Connections tab | Google Search Console and GA4 via Google sign-in (read-only). Pick the property, see real numbers, check again, disconnect. Later platforms are listed with their phase |
| Dashboard | Profile progress, connection status, live Search Console and GA4 numbers, agent roster, setup checklist |

What each role can do:

| | Owner | Content reviewer | Tech team |
|---|---|---|---|
| Edit Site Profile | ✓ | ✓ | view only |
| Add, edit and delete websites | ✓ | | |
| Connect platforms | ✓ | | |
| Add or remove people | ✓ | | |

## SEO profile audit

The dashboard checks saved priority page URLs, repeated keywords and competitor domains. Local sites also get location checks, and shops get product URL checks. Each finding links to the relevant profile section. The audit makes no external requests and does not verify page contents or availability. Run the tests with `node --import tsx --test tests/*.test.ts`.

## Run it locally

Use Node.js 24 to match Vercel.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. The first visit asks you to create the owner account.

Copy `.env.example` to `.env.local` and set `DATABASE_URL` to your Supabase Postgres transaction pooler connection string (port 6543). Apply `database/schema.sql` using the Supabase SQL editor before starting the app. The app uses the private `seo_agent` schema and does not need Supabase Auth or browser API keys.

In development, `SESSION_SECRET` and `ENCRYPTION_KEY` are generated into `./data` if they are not set. `./data` is not committed. Any previous local SQLite database is kept on disk but is not automatically imported into Postgres.

## Connect Google Search Console and GA4

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project.
2. Enable **Google Search Console API**, **Google Analytics Admin API** and **Google Analytics Data API**.
3. Set up the **OAuth consent screen**. While it is in "Testing", add the Google accounts that will connect as test users.
4. Create an **OAuth client ID** of type *Web application*, with this authorised redirect URI:
   `<APP_URL>/api/connections/google/callback`
5. Copy `.env.example` to `.env.local` and fill in `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_URL`, then restart.

The app asks only for read-only scopes (`webmasters.readonly`, `analytics.readonly`). Tokens are encrypted at rest with AES-256-GCM.

## Production

Set `SESSION_SECRET`, `ENCRYPTION_KEY` (each `openssl rand -hex 32`), `APP_URL` and the Google values. The app refuses to start a session without them.

```bash
npm run build
```

```bash
npm start
```

### Vercel

1. Apply `database/schema.sql` to your Supabase project once.
2. Set `DATABASE_URL` in Vercel to the transaction pooler connection string (port 6543). The database user needs usage on `seo_agent`, select/insert/update/delete on its tables, and usage/select on its sequences. Keep this value server-only.
3. Set `SESSION_SECRET`, `ENCRYPTION_KEY`, and `APP_URL` (your deployed HTTPS URL). Keep both secrets stable across deployments. Do not enable generated secrets in production.
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` if you want Google connections, and register the deployed callback URL in Google Cloud.
5. Redeploy, then visit `/setup` to create the owner account.

The app uses hosted Postgres through node-postgres and writes no database files to the Vercel filesystem. Queries use no named prepared statements, for compatibility with Supabase transaction pooling. Schema changes are applied separately from app startup, so the runtime database user does not need permission to create tables.

## Code map

| Path | What it is |
|---|---|
| `src/lib/profile-schema.ts` | Every Site Profile field, which site types show it, completeness scoring. Agents will read the same definitions |
| `src/lib/db/` | Database schema and connection |
| `src/lib/auth.ts` | Sessions, password hashing, role checks |
| `src/lib/google.ts` | Google OAuth, token refresh, property lists, live data check |
| `src/lib/agents.ts` | The agent roster and the phase each agent arrives in |
| `src/app/actions.ts` | All server actions (forms) |
| `src/app/(app)/` | Dashboard, Site Profile, Connections, Settings, Add website |
| `docs/screenshots/` | Screens from the test run |

## Next: Phase 2

Technical & indexing and On-page agents, a weekly scheduler, tech spec documents for your developers, and re-checking the live site after fixes.
