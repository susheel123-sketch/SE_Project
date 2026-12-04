# Revive — Software Engineering, Fall 2026

Revive is a web marketplace that connects owners of broken or unwanted electronics with verified local repair shops. Owners send a repair or trade-in request to up to 3 shops, compare quotes or offers, book a drop-off slot, and track the job until handover.

**Team:** Susheel Kumar (30935) · Muhammad Alam (30592) · Rohan Lohana (31686)

| | Link |
|---|---|
| Trello board (backlog, sprints, Definition of Done) | https://trello.com/b/jFQGdQdh/revive-software-engineering |
| Repository | https://github.com/susheel123-sketch/SE_Project |
| Live web app | https://se-project-indol.vercel.app |
| Live backend health check | https://revive-api-p12o.onrender.com/api/health |

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18 + Vite, React Router, Leaflet + OpenStreetMap |
| Backend | Node.js + Express (REST API), JWT login, bcrypt password hashing, multer for uploads |
| Database | PostgreSQL (our own schema, `backend/src/schema.sql`). Photos are stored in the database (`request_photos`, bytea). |
| Hosting | Backend on Render · Web app on Vercel · PostgreSQL on Neon |

No no-code tools and no managed backends (such as Firebase). The Express backend is ours and talks to PostgreSQL directly.

## Folder layout

```
backend/            Express API
  src/schema.sql    all tables
  src/routes/       auth, shops, admin, requests, photos, quotes, jobs, profile
  src/seed.js       demo accounts and shops
  tests/            automated API tests
frontend/           React web app
  src/pages/        one file per screen
```

## What works (Sprint 1 and Sprint 2)

| Story | Sprint | What the user can do |
|---|---|---|
| #29 Fake and damaged photo files rejected | 2 | Uploads are checked by file content (JPG or PNG signature). Fake files are rejected. |
| #15 Owner sends a request to up to 3 shops | 2 | Owner sends a draft request to 1 to 3 verified shops. Shops see requests sent to them. |
| #9 Shop submits a quote or offer | 2 | Shop sends, edits and withdraws a quote (repair) or offer (trade-in). Owner compares them. |
| #10 Owner accepts a quote and books a slot | 2 | Owner accepts one quote, picks a drop-off date and time, and the other quotes are declined. |
| #7 Owner submits a trade-in request | 2 | Trade-in request with condition, IMEI or serial (up to 40 characters) and a seller declaration. |
| #11 Owner confirms handover, shop records outcome | 2 | Owner ticks the data-erase checklist and confirms handover. The shop then records the outcome and closes the job. |
| #8 Owner searches and filters shops | 2 | Search shops by name and device category ("Find a Shop"). |
| #20 Owner views and edits profile | 2 | View and edit name, email and phone (`GET/PUT /api/profile`). |
| Sign up with a role, log in and out | 1 | `/signup`, `/login` · `POST /api/auth/signup`, `POST /api/auth/login` |
| Shop creates and edits its profile and services | 1 | `/shop/profile`, `/shop/services` |
| Admin verifies or unverifies a shop | 1 | `/admin/shops` |
| Owner creates, views, edits and cancels a repair request with photos | 1 | `/requests/new`, `/requests` |

Not yet built: #16 job status, #17 rate and review a shop, #18 trade-in inspection, #19 password reset.

## Run it on your computer

You need Node.js 18+ and a PostgreSQL database (local, or a free Neon database).

```bash
# 1. Backend
cd backend
cp .env.example .env        # then put your DATABASE_URL and a JWT_SECRET in .env
npm install
npm run seed                # creates tables + demo accounts and shops
npm run seed:demo           # optional: realistic demo data (8 verified shops, 5 owners, requests, quotes, jobs)
npm run dev                 # API on http://localhost:4000

# 2. Web app (second terminal)
cd frontend
cp .env.example .env        # VITE_API_URL=http://localhost:4000
npm install
npm run dev                 # open http://localhost:5173
```

**Demo accounts** (password `Revive@2026`). For the final demo use **`ayesha@revive.demo`** (owner with requests at every stage, loaded by `npm run seed:demo`). Base accounts: `admin@revive.demo`, `owner@revive.demo`, `fixit@revive.demo`, `laptopcare@revive.demo`, `gadgetclinic@revive.demo` (this last shop is unverified, for the admin demo).

## Tests

```bash
cd backend
DATABASE_URL=postgresql://…/a_throwaway_db npm test
```

There are 83 automated backend tests (Node's built-in test runner + supertest). They call the real API against a real PostgreSQL database, and cover the main paths plus invalid input, permissions (401/403/404) and limits (5 photos, 5 MB, 3 shops, 40-character IMEI). Test IDs run from TC-01 to TC-106.

⚠️ The tests **wipe the database they run on**. Never point them at the live database.

## Branching

- `main`: always deployable. Updated from `develop` through a reviewed pull request at the end of a sprint.
- `develop`: integration branch for the current sprint. This is the default branch.
- `feature/<card-number>-<short-name>`: one branch per Trello story, merged into `develop` through a pull request with one review.

## Deployment

See [DEPLOY.md](DEPLOY.md).
