# CivicSense API (Django + PostgreSQL)

The browser client uses this Django API as the source of truth. Authentication is JWT based; citizen identity and report ownership are derived from the authenticated user. No local account or report fallback is enabled.

## Local development

Requirements: Python 3.11+ and the Python packages in `requirements.txt`. Development defaults to a persistent `backend/db.sqlite3`; set `DATABASE_URL` to PostgreSQL to switch databases without changing the models.

1. Copy `.env.example` to `.env`. Keep `DEBUG=True` and use only development secrets. The example uses SQLite by default. Do not commit `.env` or use the development key in production.
2. If switching to PostgreSQL, create the database and role matching `DATABASE_URL`, or use the PostgreSQL service in `docker-compose.yml`.
3. From `backend/`, install dependencies and generate/apply the initial schema migrations:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   python manage.py makemigrations users departments complaints maps analytics ai notifications reports
   python manage.py migrate
   ```

   The committed initial migrations create the user, department, complaint, attachment, audit, and notification tables. Never generate production schema changes from application startup. SQLite creates `backend/db.sqlite3` on migration.

4. Optional: set `ENABLE_DEV_DEMO_LOGIN=true` in the development `.env`, then run `python manage.py setup_dev_demo_user`. This writes a citizen record with a hashed password to the configured database. The demo account is Eshaan Roy, `+91 98765 43210` / `demo1234`; it is unavailable unless both the development setting and explicit opt-in are enabled.
   For temporary admin demos, set `ENABLE_DEV_DEMO_ADMIN=true` and run `python manage.py setup_dev_demo_admin`. The development-only Admin Login credentials are phone `+91 98765 43213` / password `CivicAdmin!2026`. Both `DEBUG=True` and this explicit opt-in are required by the seed command.
   Worker accounts are never seeded: the roster starts empty and reflects only workers created through the admin **Workers** screen (or `POST /api/v1/staff/workers/`).
5. Start the API with `python manage.py runserver 0.0.0.0:8000`, then start the Vite client. Vite proxies `/api` requests to `http://127.0.0.1:8000`.

`docker compose up --build db redis` starts PostgreSQL and Redis. The backend container currently needs the same generated migrations and demo-account command before the demo login can be used.

## Staff & Worker Operations System

One **Staff & Operations Login** (`POST /api/v1/staff/login/`, phone + password) serves both managers and field workers. Admin roles (`MODERATOR`, `AUTHORITY`, `SUPER_ADMIN`) land in `/admin`; `WORKER` accounts land in the `/worker` portal. Citizens are rejected at this endpoint and use the citizen sign-in.

Endpoints (all under `/api/v1/`, staff endpoints require a moderator/authority role):

- `GET/POST /staff/workers/` — list/create worker IDs. Creation takes `full_name`, `phone` (E.164, unique), `password` (hashed with `make_password`), and `profession` (standard list or custom). `PATCH /staff/workers/{id}/` manages `is_active`, `is_available`, `profession`, and `new_password` resets.
- `GET /staff/workers/eligible/?q=<prefix>&profession=<name>` — assignment picker. Professions and names filter by **prefix** (`e` → Electrician/Engineer, `p` → Plumber, `r` → Rajmistri/Road & Pothole Crew). The dynamic workload threshold starts at `T=3` and shows workers with `active_jobs_count < T`; while **every** worker in the filtered pool has `>= T` jobs, `T` raises by `+3` (3 → 6 → 9 → 12 …). Results are sorted by `-rating_score, -on_time_completions, active_jobs_count`. Active jobs = reports in `ASSIGNED`, `PROCESSING`, or `PENDING_VERIFICATION`.
- `POST /complaints/{id}/assign-worker/` — `{worker_id, deadline_at | estimated_hours | time_limit_minutes}`. Moves the report to `ASSIGNED` and notifies the worker.
- `GET /worker/tasks/?status=active|pending|completed` — the logged-in worker's assigned reports, including the citizen's before photos and deadline.
- `POST /worker/tasks/{id}/complete/` — multipart `after_photo` (**required**) + optional `notes`. Moves the report to `PENDING_VERIFICATION` (not directly Resolved).
- `GET /complaints/worker-reports/` — admin verification queue with before/after photo URLs, deadline vs. completion timestamps, worker and citizen info.
- `POST /complaints/{id}/approve/` — marks the report `RESOLVED`, evaluates `completed_on_time` (worker submission at/before `deadline_at`), accumulates the worker's rating, and creates a `CitizenNotification` for the reporting citizen.
- `POST /complaints/{id}/rework/` — returns the report to `ASSIGNED`, increments `rework_count`, and notifies the worker.
- `GET /notifications/citizen/`, `POST /notifications/citizen/{id}/read/`, `POST /notifications/citizen/read-all/` — citizen "your report is Done" inbox with unread counts.

**Rating policy (cumulative points):** on-time completion `+1.0`, late completion `+0.25`. `on_time_completions` and `total_completed` are tracked per worker; the assignment picker always lists higher-rated workers first.

## Persistence and media

- PostgreSQL is authoritative for users, complaints, complaint audit history, and attachment metadata.
- Development uploads use Django's local `backend/media/` filesystem. Production settings select private S3 storage; configure `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_STORAGE_BUCKET_NAME`, and `AWS_S3_REGION_NAME` in the server environment. The client never receives storage credentials.
- Voice reports accept browser-recorded WebM, OGG, MP4/M4A, WAV, or MP3 files up to 20 MiB, and store the selected language/transcript with the report. Speech recognition runs in the browser and requires a browser that implements Web Speech recognition; microphone audio remains available when recognition is unsupported.
- Captured report photos are uploaded as multipart files. Each file is image-validated and limited to 10 MiB; a report accepts no more than two. Attachment records store MIME type, size, and SHA-256 hash. Keep `MEDIA_ROOT` on a persistent volume in development/container deployments.
- To make report photo retrieval private in production, the S3 bucket must remain private and the API must be deployed behind HTTPS. The current serializer emits storage signed URLs to authenticated API callers.

## API and security

The API is mounted under `/api/v1/`. Authentication endpoints are `/auth/register/`, `/auth/login/`, `/auth/logout/`, and `/auth/users/me/`. Citizen reports are submitted through `/complaints/`, listed through `/complaints/my/` or `/reports/my/`, and plotted through `/map/complaints/`. Dashboard counts are at `/dashboard/summary/`; admin report/detail/status/map/summary APIs are under `/reports/admin/`. Complaint status writes require an authenticated moderator/authority role; global analytics also require that role. Passwords are Django password hashes, login attempts are tracked, and anonymous/authenticated request throttles are enabled. The Vite client persists only backend-issued access/refresh tokens and a convenience profile record; all identity is reloaded from `/auth/users/me/`.

Use `DJANGO_SETTINGS_MODULE=config.settings.production` in production with a unique secret, HTTPS, correct `ALLOWED_HOSTS`, PostgreSQL, and private object storage. Configure backups and test restores for PostgreSQL and the media bucket. Redis/Celery are optional for the core API; failed background queue dispatch does not invalidate an already committed report or status change.

## Verification

After installing backend dependencies and starting PostgreSQL:

```powershell
python manage.py check
python manage.py migrate
python manage.py test
```

Run `python -m pytest --ds=config.settings.development` for the API integration and model tests. Then verify registration/login with API calls, submit a report with zero, one, and two photos, verify citizen ownership and dashboard/map results, and confirm a citizen receives `403` on moderator analytics and status-update endpoints.

With the development server running, `python tests/live_smoke_operations.py` exercises the full operations loop over real HTTP (staff login, worker creation, +3 threshold, assignment, before/after verification, approval, rating, citizen notification) and cleans up its smoke data afterwards.
