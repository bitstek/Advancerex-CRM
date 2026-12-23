# AdvanceRex — Rex Insurance

Monorepo foundation for the Rex Insurance platform. It contains the React web
client (`frontend/`) and the Express API (`backend/`) with one scaffolded
module folder for each insurance domain.

> Status: **setup complete, business logic not started.** The backend domain
> modules currently expose placeholder `GET` endpoints; they are meant to be
> replaced using the architecture/requirements document.

## Tech stack

| Layer | Stack |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 7, React Router 7 |
| Backend | Node.js, TypeScript, Express 5, CORS, dotenv, tsx (dev) |

No database, authentication provider, or testing framework has been chosen yet
— those decisions are left open until the architecture document is shared.

## Project structure

```text
advancerex/
├── frontend/
│   ├── src/
│   │   ├── components/        # StatusBadge (reusable UI)
│   │   ├── pages/             # HomePage, NotFoundPage
│   │   ├── layouts/           # MainLayout (header + outlet)
│   │   ├── routes/            # AppRoutes (React Router config)
│   │   ├── services/          # http.ts client, system.service.ts
│   │   ├── hooks/             # useBackendHealth
│   │   ├── context/           # AppContext / AppProvider / useApp
│   │   └── utils/             # format helpers
│   ├── package.json
│   └── ...
│
├── backend/
│   ├── src/
│   │   ├── config/            # env.ts
│   │   ├── middlewares/       # error + not-found handlers
│   │   ├── modules/
│   │   │   ├── auth/          # each module has routes / controller / service
│   │   │   ├── brokers/
│   │   │   ├── users/
│   │   │   ├── organisation/
│   │   │   ├── customers/
│   │   │   ├── leads/
│   │   │   ├── quotations/
│   │   │   ├── payments/
│   │   │   ├── documents/
│   │   │   ├── policies/
│   │   │   ├── renewals/
│   │   │   ├── claims/
│   │   │   ├── commissions/
│   │   │   ├── finance/
│   │   │   ├── wallets/
│   │   │   └── reports/
│   │   ├── shared/            # async-handler, shared helpers
│   │   ├── app.ts             # Express app, middleware, route mounting
│   │   └── server.ts          # HTTP server + graceful shutdown
│   ├── package.json
│   └── ...
│
└── README.md
```

## Prerequisites

- Node.js 20.19+ (verified on Node 26)
- npm 10+

## Getting started

Dependencies are already installed and lockfiles are committed. To reinstall:

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 1. Run the backend

```bash
cd backend
copy .env.example .env      # Windows (use `cp` on macOS/Linux)
npm run dev
```

- API base URL: `http://localhost:5000/api`
- Health check: `http://localhost:5000/api/health`

### 2. Run the frontend

Open a second terminal:

```bash
cd frontend
copy .env.example .env      # optional; defaults are fine
npm run dev
```

- Web app: `http://localhost:5173`
- Vite proxies `/api/*` to `http://localhost:5000`
- The dashboard calls `/api/health` and shows whether the backend is reachable.

> Windows note: if PowerShell rejects `npm` with a script execution-policy
> error, use `npm.cmd` instead (for example `npm.cmd install`).

## Environment variables

**backend/.env**

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime mode |
| `PORT` | `5000` | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed origins (comma-separated) |

**frontend/.env**

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | API prefix used by `services/http.ts` |

Both apps run without a `.env` file because defaults are built in.

## Scripts

**backend**

| Command | Description |
| --- | --- |
| `npm run dev` | Start API with hot reload (tsx watch) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled API |
| `npm run typecheck` | Type-check without emitting |

**frontend**

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check and build production bundle |
| `npm run preview` | Preview production build |
| `npm run typecheck` | Type-check without emitting |

## Backend modules

Every module is mounted at `/api/<module>` and currently has a placeholder
`GET /api/<module>` that returns `{ "success": true, "data": [] }`.

`auth`, `brokers`, `users`, `organisation`, `customers`, `leads`,
`quotations`, `payments`, `documents`, `policies`, `renewals`, `claims`,
`commissions`, `finance`, `wallets`, `reports`

Each module folder follows the same layout:

```text
<module>/
├── <module>.routes.ts       # Express router
├── <module>.controller.ts   # Request/response handling
└── <module>.service.ts      # Domain logic (currently returns [])
```

Add real endpoints per the architecture document, then register any new
routers in `backend/src/app.ts`.

## Verified

- `backend`: typecheck, build, `/api/health`, module placeholder route, and 404 handler
- `frontend`: typecheck, production build, dev server, and `/api/health` proxy

## Next steps

Share the architecture/requirements document and the business logic can be
implemented module by module — starting with the database layer, then auth,
organisation/users, and the core insurance flow (customers → leads →
quotations → policies → payments → renewals → commissions → claims).
