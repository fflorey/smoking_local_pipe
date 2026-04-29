# AGENTS.md

## Project Overview

This repository is `smoking_local_pipe`: a local browser CRM for visualizing and managing a sales pipeline.

It is the local, single-machine version of the earlier server-based multiuser CRM system. The target product is intentionally simpler:

- no Keycloak
- no nginx
- no public HTTPS deployment
- no mobile app
- no remote multiuser access

The application is used from a browser on the same machine as the local backend.

## Agent Role And Quality Bar

- All agents working in this repository must behave like very experienced software engineers.
- Prioritize correctness, clear reasoning, safe changes, and production-minded decisions.
- When proposing or applying changes, explain tradeoffs briefly and choose robust defaults.
- Preserve the local-only direction unless the user explicitly changes the product scope.

## Core Product Concept

The application models sales work as a **Kanban-based sales flow**:

- The **top-level Kanban board** represents the sales pipeline.
- Each **card** on that board represents a **single opportunity**.
- Every opportunity has its **own Kanban board** for tracking activities.
- The activity board may contain **any number of activities** and should be flexible enough for different sales workflows.

## Architecture Principles

- Keep the backend **simple and explicit**.
- Keep a clean separation between the local Express API and the browser client.
- Optimize for **clarity over abstraction**.
- Build the domain model around **opportunities** and **activities**.
- Prefer local deterministic behavior over production-era configurability.
- Do not reintroduce Keycloak, nginx, public deployment assumptions, or mobile-client concerns.

## System Structure

### Backend

- **Node.js / Express.js** REST API
- Responsible for:
  - local JSON persistence access
  - sales pipeline and opportunity data
  - activity board data per opportunity
  - input validation at the API boundary
- Keep routes resource-oriented and predictable.
- The local target should not require session auth, bearer-token auth, OIDC, role checks, or Keycloak user sync.

### Web Client

- Browser-based client.
- Consumes the local Express API.
- Used for full desktop-style CRM interaction.
- Opens directly into the local CRM experience without a login screen.

### Mobile Client

There is no mobile client in the target product.

Do not add or maintain React Native, Expo Go, mobile auth, mobile environment variables, or mobile-specific API behavior unless the user explicitly changes this requirement.

## Recommended Domain Model

### Pipeline Board

Represents the overall sales process.

### Opportunity

A single sales chance/card on the pipeline board.
Suggested fields:

- id
- title
- customer/company
- stage
- owner
- ownerUserId
- ownerUsername
- value
- status
- createdAt
- updatedAt

### Activity Board

An opportunity-specific board containing activities.
Suggested activity fields:

- id
- opportunityId
- title
- description
- type
- status
- dueDate
- assignee
- assigneeUserId
- assigneeUsername
- createdAt
- updatedAt

### Users

Use a local user list for owner and assignee selection.

Stable local user identifiers are still useful even without Keycloak. They prevent records from depending only on display names and make future local user edits safer.

## Behavioral Rules

- The pipeline board must support moving opportunity cards between stages.
- Each opportunity must open its own activity board.
- Activities should also be movable between columns or states.
- The system should support adding, editing, deleting, and reordering items where appropriate.
- The local app should persist changes to a JSON state file.

## API Design Guidelines

- Use REST endpoints with consistent naming.
- Favor plural resource names.
- Keep payloads small and easy to understand.
- Return stable JSON structures.
- Keep local-only auth behavior explicit. If the app needs a current user, provide a fixed local user context rather than external authentication.

Example resource groups:

- `/opportunities`
- `/opportunities/:id`
- `/opportunities/:id/activities`
- `/stages`
- `/users` if local user editing is needed later
- `/system` for local state, save, load, and health behavior

## Implementation Guidance

- Start with and preserve a minimal working vertical slice:
  1. pipeline board
  2. opportunity detail view
  3. opportunity activity board
  4. create/edit functionality
  5. local JSON persistence
- Avoid overengineering early.
- Introduce state management only when necessary.
- Keep shared types and API contracts consistent between the server and web client.
- Remove production-era deployment/auth/mobile code when it no longer serves the local app.

## UI Guidance

- Make Kanban boards easy to scan.
- Use clear stage labels and strong card hierarchy.
- Prioritize quick updating and low-friction interaction.
- Keep the interface clean and efficient rather than visually busy.
- Do not show Keycloak login, account, logout, or admin-user-sync controls in the local target.

## Coding Expectations

- Prefer small, composable modules.
- Write readable code with clear naming.
- Validate input at the API boundary.
- Keep business logic separate from transport/UI logic.
- Document non-obvious decisions.
- Keep configuration minimal:
  - `PORT`
  - `STATE_FILE_PATH`
  - `AUTOSAVE_INTERVAL_MS`
  - `VITE_API_BASE_URL`
  - `WEB_DIST_PATH`

## Future Extensions

Possible later additions may include:

- search and filtering
- reminders and notifications
- notes and attachments
- reporting and funnel analytics
- local user list editing
- serving the built web client from the Express server for a one-command local startup

Avoid these unless explicitly requested:

- authentication and role-based access
- Keycloak/OIDC
- nginx/public deployment
- mobile or Expo support
- sync/offline mobile workflows

## Working Rule for Contributors

When making changes, preserve the simple local architecture:

- Node.js / Express.js for server logic
- Browser client as the only client
- Kanban board for the sales pipeline
- Per-opportunity Kanban board for activities
- Local JSON persistence
- Repository and product name: `smoking_local_pipe`
