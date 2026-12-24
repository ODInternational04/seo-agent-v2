# SEO Agents

A web app that runs a team of SEO agents for every website you manage. They analyse, recommend, create content and images, and hand off approved work to your tech team.

Owners run reports manually from **Agents**. There is no scheduler. The dashboard profile audit runs separately without external requests.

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
| `src/lib/profile-schema.ts` | Every Site Profile field, which site types show it, completeness scoring. The profile audit uses the same definitions |
| `src/lib/db/` | Database schema and connection |
| `src/lib/auth.ts` | Sessions, password hashing, role checks |
| `src/lib/google.ts` | Google OAuth, token refresh, property lists, live data check |
| `src/lib/agents.ts` | Dashboard agent roster |
| `src/app/actions.ts` | All server actions (forms) |
| `src/app/(app)/` | Dashboard, Site Profile, Connections, Settings, Add website |
| `docs/screenshots/` | Screens from the test run |

## Manual reports

The owner can run the applicable agents from /agents. Reports sample up to five HTTPS pages on the selected site, three competitor homepages and four submitted backlink sources. They check robots rules, static HTML, link and title changes, local business details, social metadata and question coverage. PageSpeed receives the homepage URL. Search Console and GA4 comparisons require connected properties. Missing data is identified in each report. Local SEO appears for local sites only.

The most recent 12 reports and a comparison snapshot are stored under _seoReports in each site profile. Reviewers and owners can mark findings approved or in need of work. Tech users have read access. Nothing publishes content or sends outreach.

Optional GPT-6 Luna generation requires OPENAI_API_KEY on the server and explicit owner selection per run. Two metered requests generate a draft and a single model response without web search. Input includes the first keyword or service and selected brand, business, audience and conversion fields. The combined output limit is 1,450 tokens. A model mention is not a verified citation. No AI requests run by default.

Use Node 24. Run tests with `node --import tsx --test tests/*.test.ts`.

## Crawl and integrations

See the [manual setup and credentials guide](docs/integrations.md) for provider access, limits, backlink verification and the social draft planner.
