# SEO Agents

A web app that runs a team of SEO agents for every website you manage. They analyse, recommend, create content and images, and hand off approved work to your tech team.

This is **Phase 1: the foundation**. It contains no agents yet. It provides what they will rely on.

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

## Run it locally

Requires Node.js 20.9 or later.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. The first visit asks you to create the owner account.

In development, `SESSION_SECRET` and `ENCRYPTION_KEY` are generated into `./data` if they are not set. The database is SQLite at `./data/app.db`. `./data` is not committed.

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

SQLite suits a single server with a persistent disk (a VPS, Railway or Fly.io with a volume). For serverless hosting such as Vercel, move to Postgres: the Drizzle schema in `src/lib/db/schema.ts` carries over.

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
