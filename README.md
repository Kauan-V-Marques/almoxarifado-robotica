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

| Dashboard | Project with its 3D model |
|---|---|
| ![Captain dashboard](docs/painel.png) | ![Project page](docs/projeto.png) |
| **Components** | **Sign in** |
| ![Component list](docs/componentes.png) | ![Sign-in page](docs/login.png) |

The UI is in Portuguese (the team's language); code, API and docs are in English.

## Features

- **Several stockrooms:** Eletrônica, Seguidor de linha, Combate, Hockey, Sumô, Sumô Jr and Gestão come ready; captains create, rename and delete others, and the same part can exist in more than one
- **Team by category:** people belong to one or more of the same categories as the stockrooms, and the captain filters the team by them
- **Excel:** import the inventory a team already has, whatever its layout. Columns are recognized by title (synonyms, abbreviations, typos) and then by content, in any order and even without a header; the category is suggested from the part name; what is missing is listed and can be filled in row by row or for all at once, and repeated rows can be merged. Nothing is saved before confirming. The list on screen can be exported too
- **Permissions:** captains choose, per member and for new accounts, who can borrow, register or edit components, manage stockrooms, see everyone's loans or return them, see or edit projects, download project files, and whether a member sees every stockroom or only the ones of their categories
- **Two roles:**
  - the **captain** registers components and stockrooms, sees everyone's loans, and manages accounts (promote, demote, block, delete, assign to categories)
  - a **member** borrows and returns only their own items
- **Accounts:** sign in with Google, or create an account with e-mail confirmation; password reset by e-mail
- **Photo:** optional on every component, taken or chosen on the phone, reduced in the browser and downloaded only when its row is on screen
- **Weight, price and size:** optional on every component, typed the Brazilian way (`1,2 kg`, `R$ 39,90`), imported from and exported to Excel
- **Projects:** each robot has a page with its photo, a weight and cost chart, its parts and its files
  - parts come from the stock (their weight and price too) or are typed in with an estimated weight, such as printed plastic; the total is compared with the weight limit of the category
  - the stock is shared between projects, oldest first: with 10 batteries and 11 robots, the page says that one is missing and for which robot
  - Fusion, SolidWorks, STEP, STL and other files are kept for the team to download, and an **STL is shown in 3D** next to the charts (three.js, loaded only when there is a model)
- **Search:** by name, code or place, ignoring accents, case and word order (`ultrassonico hc` finds *Sensor ultrassônico HC-SR04*)
- **Stock:** available = total minus what is currently on loan, with a minimum-stock alert
- **Loans:** due date, purpose and automatic overdue flag; when only some of the units come back, the rest stays on loan; whoever has the part can ask for more time, and the list shows how many days are left and how many times the deadline was extended
- **Look:** drawn from a line-following track: a small robot drives along the menu line to the open page, stockrooms are drawers that light up when something needs restocking, and each category has its own animated scene in plain SVG and CSS (line follower, sumo, combat, hockey, circuits, planning), a robot that fetches or shelves the box when a part is borrowed or returned, another that drives towards the finish flag as each loan approaches its due date, light and dark themes, phone layout with cards instead of wide tables, and no motion for people who ask the system for less
- **Dashboard:** totals, items to restock, the user's open loans and the team's overdue loans
- **Shared validation:** the same Zod schemas validate the forms in the browser and the requests in the API

## Security and business rules

| What | How |
|---|---|
| Passwords | `scrypt` with a random salt (native Node crypto), compared in constant time |
| Session | 15-minute JWT access token kept **only in memory**, plus a random refresh token in an **httpOnly + SameSite=Strict** cookie |
| Google sign-in | OpenID Connect authorization code flow with **PKCE, state and nonce**; accounts are matched by Google's permanent ID, and an existing account is linked by e-mail only when Google is authoritative for that address |
| E-mail links | Random single-use tokens (24 h to confirm, 1 h to reset), stored as SHA-256 and carried after the `#` so they never reach server logs; the account exists only after confirmation |
| Password reset | Ends every session of that account; sign-up and reset answer the same whether or not the e-mail has an account |
| E-mail abuse | Per-IP limit plus at most 5 messages per hour to the same address |
| Refresh | **Rotation:** each refresh token works once and only its SHA-256 hash is stored; logout revokes it |
| Brute force | Per-IP login rate limit (`X-Forwarded-For` is honoured only with `TRUST_PROXY=true`), and the same message for unknown e-mail and wrong password |
| Spreadsheets | The browser reads the file and sends only the rows, so the server never opens an uploaded file; the import runs in one transaction, all or nothing |
| Uploads | Extension allowlist, 50 MB per file and a total quota; streamed to a temporary file and then to the database in 1 MB chunks, never whole in memory; photos are checked by their first bytes; downloads are always `attachment` with `nosniff`, so an uploaded file never runs in the site's origin |
| Accounts | Role, permissions and block are read from the database on every request, so a change takes effect immediately, not when the 15-minute token expires; nobody can change their own account or the main captain's (`CAPTAIN_EMAIL`); deleting an account with loan history erases its personal data and keeps the loans |
| Authorization | Captain-only routes are blocked in the API (403), not just hidden in the UI; a member cannot read or return someone else's loan |
| Concurrency | A loan locks the component row (`SELECT ... FOR UPDATE`) and only then, in a second statement, adds up what is on loan: two requests for the last unit never both succeed |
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
| Front-end | React 19, TypeScript, Vite, React Router, TanStack Query, React Hook Form, Zod, Tailwind CSS, three.js |
| Back-end | Node.js 24, Fastify 5, Drizzle ORM, PostgreSQL 18, JWT, Zod |
| Tests | Vitest, Testing Library, MSW, a real PostgreSQL database for the API |
| Infra | npm workspaces (monorepo), Docker, nginx, GitHub Actions, GitHub Pages |

### API

All routes except auth and health require `Authorization: Bearer <access token>`. Names in code style in the *Who* column are permissions a captain can grant; captains have all of them.

| Method | Path | Who | Notes |
|---|---|---|---|
| `POST` | `/api/auth/login` · `/refresh` · `/logout` | anyone | rate-limited login; refresh rotates the cookie |
| `POST` | `/api/auth/register` · `/confirm-email` | anyone | e-mails a link; confirming creates the account and signs in |
| `POST` | `/api/auth/forgot-password` · `/reset-password` | anyone | e-mails a link; resetting signs in |
| `GET` | `/api/auth/google` · `/google/callback` | anyone | Google sign-in (only when configured) |
| `GET` | `/api/auth/config` | anyone | which sign-in options are on |
| `GET` | `/api/auth/me` | signed in | current user |
| `GET` | `/api/stocks` | signed in | stockrooms and how many components each one has |
| `POST` `PUT` `DELETE` | `/api/stocks[/:id]` | `manageStocks` | only an empty stockroom can be deleted |
| `GET` | `/api/components?search=&category=&stockId=` | signed in | available and on-loan quantities computed in SQL |
| `POST` `PUT` `DELETE` | `/api/components[/:id]` | `createComponents` · `editComponents` · captain | quantity cannot drop below what is on loan; components with loan history cannot be deleted |
| `GET` | `/api/components/:id/photo/:photoId` | signed in | same stockroom rule as the component |
| `PUT` `DELETE` | `/api/components/:id/photo` | `editComponents` | JPG, PNG or WebP; `createComponents` may add the first photo |
| `POST` | `/api/components/import` | `createComponents` or `editComponents` | up to 2,000 rows; `dryRun: true` returns what each row would do without saving |
| `GET` | `/api/loans?status=open\|returned\|overdue&mine=` | signed in | only your own without `viewAllLoans` |
| `GET` | `/api/loans/:id` | owner or `viewAllLoans` | `403` for other members, `404` if missing |
| `POST` | `/api/loans` | `borrow` | `422` when asking for more than is available |
| `POST` | `/api/loans/:id/renew` | owner with `borrow`, or captain | `{ days }` from today, 1 to 60; `422` if that is not later than the current due date |
| `POST` | `/api/loans/:id/return` | owner or `returnAnyLoan` | everything, or `{ quantity }` for a part; `422` if already returned |
| `GET` | `/api/projects[/:id]` · `/projects/storage` | `viewProjects` or `editProjects` | parts, what is missing in the stock, files; total space used |
| `POST` `PUT` `DELETE` | `/api/projects[/:id]` | `editProjects` · captain deletes | |
| `POST` `PUT` `DELETE` | `/api/projects/:id/items[/:itemId]` | `editProjects` | `{ componentId, quantity }` or `{ name, weightG, quantity }` |
| `POST` `DELETE` | `/api/projects/:id/files[/:fileId]` | `editProjects` | body is the file (`application/octet-stream`), `?name=&kind=file\|image` |
| `GET` | `/api/projects/:id/files/:fileId/view` | `viewProjects` | only the photo and STL files, which the page needs to draw |
| `GET` | `/api/projects/:id/files/:fileId/download` | `downloadFiles` | any file |
| `GET` | `/api/dashboard` | signed in | |
| `GET` `POST` | `/api/members` | captain | accounts with role, block and open loans |
| `GET` `PUT` | `/api/members/default-permissions` | captain | what new accounts start with |
| `PATCH` `DELETE` | `/api/members/:id` | captain | change role, permissions or categories, block or unblock; an account with open loans cannot be deleted |
| `GET` | `/api/health` | anyone | liveness: the process is up, and which commit is deployed (on Render) |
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

In development without Brevo, the e-mails (with their links) are printed in the API terminal.

## Deploy for free (Render + Neon)

The [GitHub Pages demo](https://kauan-v-marques.github.io/almoxarifado-robotica/) mocks the API in the browser. To run the **real stack** online at no cost, the repository ships a single-container image ([`Dockerfile`](Dockerfile) at the root) in which the API also serves the built web app, plus a [Render Blueprint](render.yaml):

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| R["Render free web service<br/>Fastify API + React build"]
    R -->|TLS| N[("Neon free PostgreSQL")]
```

All four services below have a free plan that covers this app, without a paid domain.

1. **Database (Neon):** sign up at [neon.tech](https://neon.tech) → *New project* (region *AWS US East 1 (N. Virginia)*, next to the Render service) → *Connect* → turn *Connection pooling* **off** → copy the connection string. The startup lock is held by a database session, which a transaction pooler does not preserve.
2. **E-mail (Brevo):** sign up at [brevo.com](https://www.brevo.com) → *Senders* → add and confirm your address → *SMTP & API* → *API keys* → create a key. Free Render services block SMTP, so the API uses Brevo's HTTPS endpoint. Without your own domain Brevo replaces the visible sender address, and messages are more likely to land in spam.
3. **App (Render):** sign up at [render.com](https://render.com) with GitHub → *New* → *Blueprint* → pick this repository → fill in `DATABASE_URL`, `CAPTAIN_EMAIL` (your e-mail), `BREVO_API_KEY` and `MAIL_FROM` (the confirmed sender). Leave the Google fields empty for now → *Deploy Blueprint*.
4. **Google:** in the [Google Cloud console](https://console.cloud.google.com/auth/overview) create a project → configure the consent screen (*External*, no extra scopes) → *Publish app*, so anyone can sign in → *Clients* → *Create client* → *Web application* → authorized redirect URI `https://<service-name>.onrender.com/api/auth/google/callback`. Paste the client ID and secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in Render's *Environment* tab.
5. Open `https://<service-name>.onrender.com` and create an account with the `CAPTAIN_EMAIL` address: it becomes the captain. Everyone else joins as a member.

The deployed app starts empty. The demo accounts (`SEED_DEMO`) have a public password, so keep them out of a real installation.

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
| `APP_URL` | `RENDER_EXTERNAL_URL`, else `http://localhost:5173` | public address of the site, used in e-mail links and in the Google redirect |
| `CAPTAIN_EMAIL` | *(unset)* | the account with this e-mail is a captain; set it to create the first one |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | *(unset)* | turn on Google sign-in; redirect URI `<APP_URL>/api/auth/google/callback` |
| `BREVO_API_KEY` / `MAIL_FROM` | *(unset)* | turn on sign-up and password reset by e-mail |
| `EMAIL_RATE_LIMIT` | `20` | sign-up and password reset requests per hour per client IP |
| `FILES_QUOTA_MB` | `350` | total space for project files and component photos, which are kept in PostgreSQL (free hosting has no permanent disk) |
| `NODE_ENV` | `development` | `production` enables secure cookies and logs only warnings and errors |
| `VITE_API_URL` | *(same origin)* | front-end build: API base URL |

## Tests

```bash
npm test          # needs PostgreSQL: docker compose up -d db (or TEST_DATABASE_URL)
```

314 tests in total; every API test file creates and drops its own database.

**API (132 tests, real PostgreSQL):**
- login, validation and the same message for wrong e-mail or password
- sign-up, e-mail confirmation, password reset, single-use and expired links
- Google sign-in against a fake Google: forged state, wrong audience, expired token, account linking
- invalid token, refresh rotation and revocation, login rate limit (also behind a proxy)
- captain/member permissions, including reading a single loan
- available-stock math, borrowing more than available, returns by someone else
- overdue loans, member registration
- stockrooms: permissions, duplicate names, deleting one that is in use, filtering
- spreadsheet import: dry run, all-or-nothing, permissions and a 2,000-row file
- permissions: each one unlocks only its own action, and hidden stockrooms stay hidden in lists, loans, edits and the dashboard
- accounts: promoting, blocking and deleting take effect on tokens already issued; two captains demoting each other
- the stockroom migration on a database that already has parts and users
- returning part of a loan, and two returns of the same loan at once
- extending a due date: who can, only forwards, and the migration on a database that already has loans
- **two concurrent loans for the last unit:** only one succeeds
- **four replicas starting together:** migrations and seed run once (advisory lock)
- the database dropping connections does not crash the API
- liveness vs. readiness with the database up and down, CORS with several origins
- projects: sharing the stock, separate permissions to view, edit and download, a file coming back byte for byte, refused types, quota, fake photos
- environment parsing (defaults, empty values, invalid port/URL/boolean)
- serving the web build: SPA fallback, cache headers for `/assets/`, 404 for missing files and JSON 404 for unknown `/api` routes

**Front-end (115 tests, MSW mocking the API):**
- sign-up, confirmation and password reset screens
- login form validation and server errors, redirect to the requested page, protected routes
- registering, searching and borrowing components, managing stockrooms and accounts
- spreadsheet import: column detection on messy sheets, filling in what is missing, merging repeated rows
- projects: creating with a photo and files, adding parts, weight chart, what a member without permission sees
- returning all or part of a loan, extending its due date, and the reason shown when a return fails
- dialogs: keyboard focus goes in, stays in and comes back on close
- silent renewal of an expired access token
- HTTP client errors: no connection, HTML error pages (502), error bodies without a message

**Shared code (67 tests):** normalisation and limits of every form, what the import does with each row, and how the stock is shared between projects.

GitHub Actions runs lint, type checks, tests (with PostgreSQL 18) and the build, builds the Docker images, boots the single-container image against PostgreSQL (site, SPA route and a real login) and publishes the demo to GitHub Pages.

The Kubernetes deployment (Helm + Terraform, tested on a real cluster in CI) lives in [infra-kubernetes-terraform](https://github.com/Kauan-V-Marques/infra-kubernetes-terraform).

## Project structure

```text
apps/api/          Fastify API
  src/auth/        login, accounts, Google sign-in, JWT plugin, password hashing
  src/mail.ts      e-mail through Brevo's HTTPS API
  src/routes/      stockrooms, components, loans, dashboard, members
  src/db/          Drizzle schema, migrations runner, seed
  src/web.ts       serves the web build when WEB_DIST_DIR is set
  drizzle/         generated SQL migrations
  test/            integration tests against PostgreSQL
apps/web/          React front-end
  src/api/         HTTP client (token refresh, error handling) and TanStack Query hooks
  src/spreadsheet/ .xlsx files in the browser: column detection, reading, export
  src/pages/       dashboard, components, loans, members, login
  src/mocks/       MSW handlers (tests and the GitHub Pages demo)
packages/shared/   Zod schemas, response types and import rules used by both sides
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
- Contas de verdade: entrar com o Google, criar conta com confirmação por e-mail e recuperar a senha
- Vários estoques (eletrônica, sumô, combate...) e tela de contas para o capitão promover, bloquear, apagar e separar a equipe por categoria
- Importação inteligente de planilhas do Excel: descobre as colunas sozinha, mostra o que falta e deixa completar na tela; também exporta
- Permissões por membro, definidas pelos capitães
- 314 testes (API com PostgreSQL de verdade, front com Testing Library + MSW), imagens Docker, CI e demonstração no GitHub Pages com a API simulada no navegador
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
