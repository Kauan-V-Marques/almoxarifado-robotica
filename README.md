<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0D1117,50:1F6FEB,100:58A6FF&height=110&section=header" alt="" width="100%">
</p>

<h1 align="center">Robotics Team Parts Inventory</h1>

<p align="center"><b>Full-stack TypeScript · React · Fastify · PostgreSQL</b></p>

<p align="center">
  <a href="https://github.com/Kauan-V-Marques/almoxarifado-robotica/actions/workflows/ci.yml"><img src="https://github.com/Kauan-V-Marques/almoxarifado-robotica/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL">
</p>

<p align="center">
  <a href="https://kauan-v-marques.github.io/almoxarifado-robotica/"><b>Open the live demo</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#security-and-business-rules">Security</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#running-locally">Run</a> ·
  <a href="#deploy-for-free-render--neon">Deploy</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#tests">Tests</a>
</p>

---

A **full-stack TypeScript** web app to manage the parts room of a robotics team: which components exist (sensors, motors, microcontrollers, batteries...), who borrowed what, what is overdue and what needs to be restocked.

**[Open the live demo](https://kauan-v-marques.github.io/almoxarifado-robotica/)**: sign in as the captain or as a member with one click. In the demo the API is mocked inside the browser (MSW) and all data is fictional.

| Dashboard | Components |
|---|---|
| ![Captain dashboard](docs/painel.png) | ![Component list](docs/componentes.png) |

The UI is in Portuguese (the team's language); code, API and docs are in English.

## Features

- **Two roles:**
  - the **captain** registers components and team members and sees everyone's loans
  - a **member** borrows and returns only their own items
- **Stock:** available = total minus what is currently on loan, with a minimum-stock alert
- **Loans:** due date, purpose and automatic overdue flag
- **Dashboard:** totals, items to restock, the user's open loans and the team's overdue loans
- **Shared validation:** the same Zod schemas validate the forms in the browser and the requests in the API

## Security and business rules

| What | How |
|---|---|
| Passwords | `scrypt` with a random salt (native Node crypto), compared in constant time |
| Session | 15-minute JWT access token kept **only in memory**, plus a random refresh token in an **httpOnly + SameSite=Strict** cookie |
| Refresh | **Rotation:** each refresh token works once and only its SHA-256 hash is stored; logout revokes it |
| Brute force | Per-IP login rate limit (`X-Forwarded-For` is honoured only with `TRUST_PROXY=true`), and the same message for unknown e-mail and wrong password |
| Authorization | Captain-only routes are blocked in the API (403), not just hidden in the UI; a member cannot read or return someone else's loan |
| Concurrency | A loan locks the component row (`SELECT ... FOR UPDATE`): two requests for the last unit never both succeed |
| Search | `%` and `_` are escaped, so searching for them is literal instead of matching everything |
| Startup | Migrations run under a PostgreSQL advisory lock, so several replicas starting together migrate and seed only once |

## Architecture

```mermaid
flowchart LR
    subgraph web [apps/web · React]
      UI[Pages + React Hook Form] --> Q[TanStack Query]
      Q --> C[HTTP client<br/>silent token refresh]
    end
    subgraph api [apps/api · Fastify]
      R[Routes + Zod] --> D[Drizzle ORM]
      H["/api/health · /api/health/ready"]
    end
    S[packages/shared<br/>Zod schemas and types] -.-> UI
    S -.-> R
    C -- "/api (JWT + cookie)" --> R
    D --> P[(PostgreSQL)]
    H -.->|select 1| P
```

In Docker, nginx serves the built front-end and proxies `/api/` to the API, so the refresh cookie stays same-site.

```mermaid
flowchart LR
    B([Browser]) -- ":8080" --> N[nginx<br/>static files + /api proxy]
    N -- "/api" --> A[API :3333]
    A --> DB[(PostgreSQL 18)]
```

| Layer | Technologies |
|---|---|
| Front-end | React 19, TypeScript, Vite, React Router, TanStack Query, React Hook Form, Zod, Tailwind CSS |
| Back-end | Node.js 24, Fastify 5, Drizzle ORM, PostgreSQL 18, JWT, Zod |
| Tests | Vitest, Testing Library, MSW, a real PostgreSQL database for the API |
| Infra | npm workspaces (monorepo), Docker, nginx, GitHub Actions, GitHub Pages |

### API

All routes except auth and health require `Authorization: Bearer <access token>`.

| Method | Path | Who | Notes |
|---|---|---|---|
| `POST` | `/api/auth/login` · `/refresh` · `/logout` | anyone | rate-limited login; refresh rotates the cookie |
| `GET` | `/api/auth/me` | signed in | current user |
| `GET` | `/api/components?search=&category=` | signed in | available and on-loan quantities computed in SQL |
| `POST` `PUT` `DELETE` | `/api/components[/:id]` | captain | quantity cannot drop below what is on loan; components with loan history cannot be deleted |
| `GET` | `/api/loans?status=open\|returned\|overdue&mine=` | signed in | members only see their own |
| `GET` | `/api/loans/:id` | owner or captain | `403` for other members, `404` if missing |
| `POST` | `/api/loans` | signed in | `422` when asking for more than is available |
| `POST` | `/api/loans/:id/return` | owner or captain | `422` if already returned |
| `GET` | `/api/dashboard` | signed in | |
| `GET` `POST` | `/api/members` | captain | |
| `GET` | `/api/health` | anyone | liveness: the process is up |
| `GET` | `/api/health/ready` | anyone | readiness: `503` while the database is unreachable |

Errors always have the shape `{ "error": "...", "details"?: { field: [messages] } }`.

## Running locally

**Everything with Docker** (PostgreSQL + API + front-end behind nginx):

```bash
docker compose up --build
```

Open http://localhost:8080 and sign in as `capitao@almox.dev` (captain) or `ana@almox.dev` (member), password `robotica123`. The front-end container starts only after the API reports ready.

**Development mode:**

```bash
npm install
docker compose up -d db
npm run db:seed                         # migrations + sample data
JWT_SECRET=a-secret-with-at-least-32-characters npm run dev:api
npm run dev:web                         # http://localhost:5173
```

## Deploy for free (Render + Neon)

The [GitHub Pages demo](https://kauan-v-marques.github.io/almoxarifado-robotica/) mocks the API in the browser. To run the **real stack** online at no cost, the repository ships a single-container image ([`Dockerfile`](Dockerfile) at the root) in which the API also serves the built web app, plus a [Render Blueprint](render.yaml):

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| R["Render free web service<br/>Fastify API + React build"]
    R -->|TLS| N[("Neon free PostgreSQL")]
```

1. **Database (Neon):** sign up at [neon.tech](https://neon.tech) → *New project* (name `almoxarifado`, region *AWS US East 1 (N. Virginia)*, the same region as the Render service: Render has no South American region, and keeping the app and the database together avoids a slow round trip on every query) → on the dashboard click *Connect* and copy the connection string. It looks like `postgresql://user:password@ep-xxx.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require` and can be pasted as is.
2. **App (Render):** sign up at [render.com](https://render.com) with GitHub → *New* → *Blueprint* → pick this repository → Render reads `render.yaml` and asks for `DATABASE_URL`: paste the Neon string → *Deploy Blueprint*.
3. Wait for the first build (a few minutes). On startup the API runs the migrations and, with the database empty, loads the demo team (`SEED_DEMO=true`). Open `https://<service-name>.onrender.com` and sign in as `capitao@almox.dev` / `robotica123`.

`JWT_SECRET` is generated by Render, `TRUST_PROXY` is on because Render sits behind a proxy, and every push to `main` redeploys automatically. Free-tier caveats: the service sleeps after a period without traffic, so the first visit after that takes about a minute to wake it up; Neon also suspends an idle database and resumes it on the next query. Limits change over time, so check the current free plans of [Render](https://render.com/docs/free) and [Neon](https://neon.com/pricing).

The same image runs anywhere that accepts a Dockerfile:

```bash
docker build -t almoxarifado .
docker run -p 3333:3333 -e DATABASE_URL=postgresql://... -e JWT_SECRET=... -e SEED_DEMO=true almoxarifado
```

## Configuration

The API validates its environment at startup and exits with a message naming each invalid variable. Empty values count as unset.

| Variable | Default | Description |
|---|---|---|
| `JWT_SECRET` | *(required)* | at least 32 characters |
| `DATABASE_URL` | `postgres://almox:almox@localhost:5432/almox` | must be a `postgres://` / `postgresql://` URL |
| `HOST` / `PORT` | `0.0.0.0` / `3333` | listen address |
| `CORS_ORIGIN` | `http://localhost:5173` | comma-separated list of `http(s)://host[:port]` origins (spaces are trimmed) |
| `LOGIN_RATE_LIMIT` | `10` | login attempts per minute per client IP |
| `TRUST_PROXY` | `false` | read the client IP from `X-Forwarded-For`; enable only behind a proxy (it is on in `docker-compose.yml`) |
| `SEED_DEMO` | `false` | load the sample team when the database is empty |
| `WEB_DIST_DIR` | *(unset)* | folder with the web build (`index.html`); when set, the API also serves the site with SPA fallback and long-lived caching for `/assets/` (set in the root `Dockerfile`) |
| `NODE_ENV` | `development` | `production` enables secure cookies and disables request logs |
| `VITE_API_URL` | *(same origin)* | front-end build: API base URL |

## Tests

```bash
npm test          # needs PostgreSQL: docker compose up -d db (or TEST_DATABASE_URL)
```

79 tests in total; every API test file creates and drops its own database.

**API (47 tests, real PostgreSQL):**
- login, validation and the same message for wrong e-mail or password
- invalid token, refresh rotation and revocation, login rate limit (also behind a proxy)
- captain/member permissions, including reading a single loan
- available-stock math, borrowing more than available, returns by someone else
- overdue loans, member registration
- **two concurrent loans for the last unit:** only one succeeds
- **four replicas starting together:** migrations and seed run once (advisory lock)
- the database dropping connections does not crash the API
- liveness vs. readiness with the database up and down, CORS with several origins
- environment parsing (defaults, empty values, invalid port/URL/boolean)
- serving the web build: SPA fallback, cache headers for `/assets/`, 404 for missing files and JSON 404 for unknown `/api` routes

**Front-end (16 tests, MSW mocking the API):**
- login form validation and server errors, redirect to the requested page, protected routes
- registering, searching and borrowing components
- silent renewal of an expired access token
- HTTP client errors: no connection, HTML error pages (502), error bodies without a message

**Shared schemas (16 tests):** normalisation and limits of every form.

GitHub Actions runs lint, type checks, tests (with PostgreSQL 18) and the build, builds the Docker images, boots the single-container image against PostgreSQL (site, SPA route and a real login) and publishes the demo to GitHub Pages.

The Kubernetes deployment (Helm + Terraform, tested on a real cluster in CI) lives in [infra-kubernetes-terraform](https://github.com/Kauan-V-Marques/infra-kubernetes-terraform).

## Project structure

```text
apps/api/          Fastify API
  src/auth/        login, JWT plugin, password hashing
  src/routes/      components, loans, dashboard, members
  src/db/          Drizzle schema, migrations runner, seed
  src/web.ts       serves the web build when WEB_DIST_DIR is set
  drizzle/         generated SQL migrations
  test/            integration tests against PostgreSQL
apps/web/          React front-end
  src/api/         HTTP client (token refresh, error handling) and TanStack Query hooks
  src/pages/       dashboard, components, loans, members, login
  src/mocks/       MSW handlers (tests and the GitHub Pages demo)
packages/shared/   Zod schemas and response types used by both sides
Dockerfile         single-container image (API + web) for free PaaS hosting
render.yaml        Render Blueprint (free web service + Neon PostgreSQL)
```

---

<details>
<summary>Português</summary>

### Almoxarifado da Equipe de Robótica

Sistema web **full stack em TypeScript** (React + Fastify + PostgreSQL) para controlar os componentes de uma equipe de robótica e os empréstimos.

- Dois papéis (capitão e membro), com as permissões garantidas na API
- Autenticação segura: senhas com scrypt, access token JWT de 15 minutos só na memória, refresh token com rotação em cookie httpOnly SameSite=Strict (no banco fica só o hash SHA-256) e limite de tentativas de login
- Trava de linha no PostgreSQL: dois empréstimos simultâneos nunca levam mais do que existe (coberto por teste)
- Os mesmos schemas Zod validam os formulários e a API
- 79 testes (API com PostgreSQL de verdade, front com Testing Library + MSW), imagens Docker, CI e demonstração no GitHub Pages com a API simulada no navegador
- Deploy gratuito da versão completa: imagem única (a API também serve o site) + Blueprint do Render com PostgreSQL no Neon

</details>

---

<p align="center">
  Made by <a href="https://github.com/Kauan-V-Marques"><b>Kauan Victor Marques</b></a> ·
  <a href="https://kauan-v-marques.github.io/curriculo/">Résumé</a> ·
  <a href="https://github.com/Kauan-V-Marques?tab=repositories">More projects</a>
</p>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0D1117,50:1F6FEB,100:58A6FF&height=80&section=footer" alt="" width="100%">
</p>
