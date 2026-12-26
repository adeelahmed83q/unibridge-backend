# UniBridge Backend API

Express + TypeScript + Prisma + PostgreSQL (Supabase) REST API for the **University & Educational Agent Portal**.

## Key Features

- **Role-Based Access Control (RBAC)**: `AGENT` and `UNIVERSITY` roles with strict backend ownership enforcement.
- **Public Signup Hardening**: `/api/auth/register` always creates `AGENT` accounts (prevents unauthorized privilege escalation to `UNIVERSITY`).
- **Dual-Mode JWT Auth**: Supports both `HttpOnly` cookies (for same-origin web sessions) and `Authorization: Bearer <token>` headers (for API clients & tests).
- **Serverless-Safe Picture Uploads**: Uses `multer.memoryStorage()` (no local disk writes) and uploads directly to **Supabase Storage** (`student-photos` bucket), capped at 4 MB to fit under Vercel's 4.5 MB request limit.
- **Server-Side Filtering & Pagination**: Search across student name/email/phone (and agent name for University users), filter by status, sort, and paginate.
- **Status Audit Trail**: Every status transition by the University appends an entry to `status_history` inside a Prisma transaction.
- **Production Hardening**: Helmet headers, strict CORS allowlist, auth rate limiting, Zod schema validation, centralized error handler, `/api/health` DB probe, and `/api/docs` OpenAPI overview.

## Folder Structure

```text
backend/
├── api/index.ts                 # Vercel serverless entrypoint
├── prisma/
│   ├── schema.prisma            # User, Application, StatusHistory models
│   └── seed.ts                  # Demo University & Agent seed data
├── src/
│   ├── config/                  # Env validation (Zod), Prisma & Supabase singletons
│   ├── middleware/              # Auth/RBAC, Zod validator, Multer memory upload, Errors
│   ├── modules/
│   │   ├── auth/                # register, login, logout, me
│   │   ├── applications/        # CRUD + status transition + scoped stats
│   │   └── health/              # DB connectivity check
│   ├── services/storage.service.ts
│   ├── utils/                   # AppError, asyncHandler, JWT helpers
│   ├── app.ts                   # Express app factory
│   └── server.ts                # Local dev server
└── tests/                       # Vitest + Supertest integration tests
```

## API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server & database connectivity status |
| `GET` | `/api/docs` | Public | OpenAPI 3.0 endpoint summary |
| `POST` | `/api/auth/register` | Public | Register a new Educational Agent |
| `POST` | `/api/auth/login` | Public | Sign in (Agent or University) |
| `POST` | `/api/auth/logout` | Public | Clear session cookie |
| `GET` | `/api/auth/me` | Auth | Fetch authenticated user profile |
| `GET` | `/api/applications` | Auth | Paginated, searchable, filtered list + KPI stats |
| `GET` | `/api/applications/:id` | Auth | Detail view + status audit timeline |
| `POST` | `/api/applications` | `AGENT` | Create application (`multipart/form-data`, requires `picture`) |
| `PATCH` | `/api/applications/:id` | `AGENT` (owner) | Edit student fields and/or replace picture |
| `DELETE` | `/api/applications/:id` | `AGENT` (owner) | Delete application & remove stored picture |
| `PATCH` | `/api/applications/:id/status` | `UNIVERSITY` | Update status + record audit note |

## Local Development

```bash
cp .env.example .env
# Fill in DATABASE_URL, DIRECT_URL, JWT_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
npm install
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
npm run dev
```

## Running Tests & Typecheck

```bash
npm run typecheck
npm test
npm run build
```

## Demo Credentials (after seeding)

- **University Admin**: `admissions@unibridge.edu` / `University123!`
- **Agent 1**: `sara.khan@globaledu.com` / `Agent123!`
- **Agent 2**: `omar.ali@horizonpath.com` / `Agent123!`
