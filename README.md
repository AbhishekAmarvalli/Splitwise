# SplitEase

[![CI](https://github.com/AbhishekAmarvalli/Splitwise/actions/workflows/ci.yml/badge.svg)](https://github.com/AbhishekAmarvalli/Splitwise/actions/workflows/ci.yml)
[![Live app](https://img.shields.io/badge/live-splitease--red.vercel.app-000000?logo=vercel)](https://splitease-red.vercel.app)

A full-stack group expense tracker: split bills with friends, see who owes whom, and settle
up in as few transfers as possible. React + Node/Express + PostgreSQL, with live updates over
Sockets when the host supports them.

**Try it:** <https://splitease-red.vercel.app> — register an account and create a group.

## Features

- **Groups** — create a group, add or remove members
- **Expenses** — equal, exact-amount and percentage splits, each with a payment method
  (cash / UPI / card / bank) so settlements match how people actually paid
- **Debt simplification** — netting plus a greedy match reduces the group to at most
  *n − 1* transfers (see [How settlement works](#how-settlement-works))
- **Real-time updates** — Socket.IO pushes expense and settlement changes to everyone in
  the group; on serverless hosts the client falls back to polling automatically
- **UPI payments** — generate a UPI QR code or deep link straight from a balance
- **Auth** — email + password with bcrypt hashes, JWTs, and rate-limited login attempts
- **Phone-first UI** — safe-area insets, 16 px inputs (no focus zoom), bottom-sheet modals

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, React Router 6, Vite |
| Backend | Node.js, Express, Socket.IO (with polling fallback) |
| Database | PostgreSQL (Neon free tier in production) |
| Auth | bcryptjs + JWT |
| CI | GitHub Actions: Jest against a real Postgres service, plus a production frontend build |

Everything runs on free tiers — see [DEPLOY.md](./DEPLOY.md).

| Service | URL |
| --- | --- |
| Frontend | <https://splitease-red.vercel.app> |
| API | <https://splitease-api-gamma.vercel.app> (health: `/api/health`) |
| Database | Neon PostgreSQL (pooled, `?sslmode=require`) |

## Getting started

Prerequisites: Node.js 18+ and a PostgreSQL database (a free
[Neon](https://neon.com) project works).

```bash
git clone https://github.com/AbhishekAmarvalli/Splitwise.git
cd Splitwise

npm run install:all

cp backend/.env.example backend/.env
#   DATABASE_URL=postgresql://<user>:<password>@<host>/<db>?sslmode=require
#   JWT_SECRET=<any long random string>

npm run dev        # API on :5000, frontend on :5173
```

The API runs schema migrations and seeds demo data on first boot. To run them explicitly:

```bash
npm run db:migrate
npm run db:seed
```

## Tests

```bash
npm test --prefix backend              # full suite (needs DATABASE_URL)
npm run test:unit --prefix backend     # pure logic only, no database
```

- `backend/__tests__/simplifyDebts.test.js` — worked examples of the settlement algorithm
- `backend/__tests__/simplifyDebts.invariants.test.js` — property-style checks over 40
  generated balance sets: money is conserved, every balance nets to zero, and no solution
  uses more than *n − 1* transfers
- `backend/__tests__/api.test.js` — end-to-end HTTP tests: registration, duplicate and
  invalid email rejection, login, groups, members, expenses and balances, including
  authorisation failures for non-members and a stale-version edit returning `409`

CI (`.github/workflows/ci.yml`) starts a PostgreSQL 16 service, migrates it, runs the whole
suite, and builds the frontend on every push and pull request.

## Concurrent edits

Every expense carries an integer `version`. A `PUT /api/expenses/:id` that includes the
`version` the client last read updates only if it still matches, then increments it; if
someone else wrote first, the request returns `409` with the current row so the client can
reload instead of silently overwriting. Omitting `version` keeps the earlier last-write-wins
behaviour for scripts. The web client does not expose an edit form yet — the endpoint is
API-only, and the tests cover both paths.

## How settlement works

`backend/src/utils/simplifyDebts.js` turns a set of net balances into a short list of
payments:

1. Net each member: `paid − owed`. A positive number means the group owes them.
2. Drop anyone within a cent of zero — they are already settled.
3. Sort debtors by how much they owe and creditors by how much they are owed.
4. Match the largest debtor with the largest creditor and transfer the smaller of the two.
5. Repeat until every balance is zero.

Because each step zeroes out at least one member, the result never needs more than
*n − 1* transfers, while the naive "everyone pays everyone they shared a bill with" view can
need up to *n(n − 1)/2*.

A circular example: A owes B ₹10, B owes C ₹10, C owes D ₹10. Pairwise that is three
payments; after netting it is one — A pays D ₹10.

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Register |
| POST | `/api/auth/login` | Log in |
| GET | `/api/auth/me` | Current profile |
| GET | `/api/auth/search?q=` | Search users |
| GET | `/api/groups` | List my groups |
| POST | `/api/groups` | Create a group |
| GET | `/api/groups/:id` | Group details |
| POST | `/api/groups/:id/members` | Add member |
| DELETE | `/api/groups/:id/members/:uid` | Remove member |
| POST | `/api/expenses` | Add an expense |
| PUT | `/api/expenses/:id` | Edit description or amount; send `version` to detect conflicts |
| GET | `/api/expenses/group/:gid` | Group expenses |
| GET | `/api/balances/:groupId` | Net balances and suggested transfers |
| POST | `/api/settlements` | Record a settlement |
| GET | `/api/settlements/group/:gid` | Group settlements |
| GET | `/api/health` | Health check |

## Project layout

```
backend/    Express API, PostgreSQL access, auth, debt simplification, Jest tests
frontend/   React + Vite client
DEPLOY.md   Vercel + Neon + Render deployment notes
```

## Deploy

See [DEPLOY.md](./DEPLOY.md): Vercel for the frontend and API, Neon for PostgreSQL, plus a
single-service Render fallback.

## License

MIT — see [LICENSE](./LICENSE).
