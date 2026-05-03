# smoking_local_pipe

`smoking_local_pipe` is a local browser CRM for managing a sales pipeline as a Kanban flow.

The product is centered around two connected boards:

- The `Opportunity Board` shows the overall sales pipeline.
- Each opportunity has its own `Activity Board` for follow-up work.

This repository is the local, single-machine version of the earlier server-based multiuser CRM system. It is intentionally simpler:

- no Keycloak
- no nginx
- no public HTTPS deployment
- no mobile app
- no multiuser authentication or role model

The intended runtime is one local Express API process plus one browser-based React client on the same machine.

## Project Structure

- `server/`
  Express.js API with in-memory state, JSON persistence, validation, and domain logic.
- `web/`
  React + Vite web client for browser usage.
- `assets/`
  Project images and branding assets.

The legacy mobile client, Keycloak theme, public deployment files, and old deployment docs have been removed from this local repository.

## Current Product Direction

The local app should optimize for low-friction personal use:

- start the backend locally
- open the web client in a browser on the same machine
- manage opportunities and activities
- persist state to a local JSON file

There is no requirement to support access from phones, remote users, or public networks.

## Current Capabilities

- Seven-stage opportunity pipeline:
  - Lead
  - Identify
  - Qualify
  - Plan Bid
  - Propose
  - Client Decides
  - Negotiate / Sign
- Per-opportunity activity board with these states:
  - To Do
  - In Progress
  - Blocked
  - Done
- Create, edit, move, and delete opportunities
- Create, edit, move, and delete activities
- Allowed-user list for opportunity owners and activity assignees
- Pipeline overview with:
  - weighted and unweighted totals
  - stage totals
  - owner-based filtering
- CSV import preview for consolidating opportunity exports from other local users
- Automatic JSON save after changes
- Resume from JSON-backed state
- Dark/light theme switch in the web client
- Rancher Desktop compatible container startup

## Data Model

### Opportunities

Each opportunity includes:

- id
- title
- customer company
- owner
- stage
- value
- estimated contract date
- currency
- probability
- status
- createdAt
- updatedAt

### Activities

Each activity includes:

- id
- opportunityId
- title
- description
- type
- assignee
- status
- dueDate
- checklist
- createdAt
- updatedAt

### Users

The local version keeps a small local user list for ownership and assignment fields.

Keep stable user identifiers in the data model even though there is no external identity provider:

- Opportunities keep `owner`, `ownerUserId`, and `ownerUsername`.
- Activities keep `assignee`, `assigneeUserId`, and `assigneeUsername`.

This preserves data stability if display names are changed later, without requiring Keycloak or another authentication provider.

## Persistence Strategy

The local version intentionally does not use a database.

- Runtime data is stored in memory.
- The full application state can be written to a JSON file.
- The server can restore the full state from that JSON file.
- Saves should continue to use the server-side save queue and atomic file replacement.

This is enough for one local backend process. If the app ever needs multiple users or multiple backend processes again, use a real database instead of stretching the local JSON persistence model.

## Tech Stack

- Backend: Node.js, Express.js, TypeScript
- Web client: React, Vite, TypeScript
- Validation: Zod

## Target Architecture

The target architecture is:

- local browser -> Vite web client
- web client -> local Express API
- Express API -> in-memory store plus JSON state file

There should be no Keycloak login flow, bearer-token validation, session-based web login, nginx reverse proxy, mobile client, or public deployment coupling in the local target.

For local development, the web client may run on Vite's dev server and call the API on `http://localhost:3001`. For a packaged local build, the server may also serve the built web assets directly if that becomes useful later.

## Environment Configuration

Keep configuration small. The local target should need only:

- `PORT`
  Optional backend port. Defaults to `3001`.
- `STATE_FILE_PATH`
  Optional path to the JSON state file. Defaults to the server data path.
- `AUTOSAVE_INTERVAL_MS`
  Optional autosave interval. `0` disables interval-based autosave.
- `VITE_API_BASE_URL`
  Optional web API base URL. Defaults to `http://localhost:3001`.
- `WEB_DIST_PATH`
  Optional backend path to the built web assets. Defaults to `../web/dist` from the server runtime.

Do not introduce Keycloak, nginx, public-domain, cookie-security, mobile, or Expo environment variables for the local target.

## Running Locally

For active development, run the backend and Vite web client separately:

```bash
cd server
npm install
npm run dev
```

```bash
cd web
npm install
npm run dev
```

Open the Vite URL, usually `http://localhost:5173`.

For a one-process local run from the repository root:

```bash
npm run install:all
npm start
```

This builds the web client, builds the server, starts Express on `http://localhost:3001`, and serves the built web app from the same local server.

## Running With Rancher Desktop

Rancher Desktop can run the app as a local container without Docker Desktop.

Recommended Rancher Desktop settings:

- Container Engine: `dockerd (moby)`
- Configure PATH: `Automatic`
- Kubernetes: disabled, unless you need it for other work

After applying those settings, restart your terminal and verify:

```bash
docker version
docker compose version
```

Start the app from the repository root:

```bash
mkdir -p data
docker compose up -d --build
```

Open:

```text
http://localhost:3001
```

The container stores the local CRM state in:

```text
./data/app-state.json
```

That directory is mounted into the container, so the state file stays on the host machine and survives container rebuilds.

Stop the app:

```bash
docker compose down
```

View logs:

```bash
docker compose logs -f
```

## CSV Consolidation

The opportunity board supports CSV export and import.

Use this when several people work in separate local copies:

1. Each person exports their opportunities as CSV.
2. The consolidating user opens the master local app.
3. They choose `Import CSV` on the opportunity board.
4. The app previews new rows, duplicate candidates, and invalid rows.
5. `Import New` imports only rows that do not match an existing opportunity.

Duplicate detection is intentionally conservative: rows with the same normalized `Title` and `Customer Company` as an existing opportunity are skipped for manual review. The import does not overwrite existing opportunities.

## Working Principles

- Preserve the simple server plus browser-client architecture.
- Keep backend routes resource-oriented and predictable.
- Validate input at the API boundary.
- Keep business logic separate from transport and UI logic.
- Prefer explicit local behavior over configurable production-era auth/deployment switches.
- Do not add mobile support back unless the product direction changes explicitly.
