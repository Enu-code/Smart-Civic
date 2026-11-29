"""
Live end-to-end smoke test against a running development server.

Usage:
    backend\\.venv\\Scripts\\python.exe backend\\tests\\live_smoke_operations.py [--base http://127.0.0.1:8000]

Verifies the complete operations loop over real HTTP:
  admin list (500 fix) → staff login (admin + worker) → worker creation →
  eligible-worker +3 threshold → assignment with deadline → worker completion
  with after photo → admin verification queue → approve → rating update →
  citizen notification delivery + mark-read → worker deletion.

Fully self-cleaning: creates a throwaway citizen report and a dedicated smoke
worker, then soft-deletes the report and deletes the worker. Demo accounts and
their stats are never modified.
"""
import argparse
import io
import random
import sys

import requests
from PIL import Image

PASSED = []


def check(label, condition, detail=""):
    if not condition:
        print(f"FAIL: {label} {detail}")
        sys.exit(1)
    PASSED.append(label)
    print(f"  ok: {label}")


def png_bytes(color):
    buffer = io.BytesIO()
    Image.new("RGB", (6, 6), color=color).save(buffer, format="PNG")
    return buffer.getvalue()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000")
    args = parser.parse_args()
    api = f"{args.base}/api/v1"

    def call(method, path, token=None, **kwargs):
        headers = kwargs.pop("headers", {})
        if token:
            headers["Authorization"] = f"Bearer {token}"
        return requests.request(method, f"{api}{path}", headers=headers, timeout=30, **kwargs)

    print("1. Admin login + complaint list (the original 500)")
    admin_login = call("POST", "/staff/login/", json={"phone": "+919876543213", "password": "CivicAdmin!2026"})
    check("staff login (admin)", admin_login.status_code == 200, admin_login.text[:200])
    admin_token = admin_login.json()["data"]["access"]
    check("admin role returned", admin_login.json()["data"]["user"]["role"] in ("SUPER_ADMIN", "AUTHORITY", "MODERATOR"))

    listing = call("GET", "/complaints/?page_size=100", admin_token)
    check("GET /complaints/ returns 200 (500 fixed)", listing.status_code == 200, listing.text[:200])
    filtered = call("GET", "/complaints/?status=SUBMITTED", admin_token)
    check("status filter works", filtered.status_code == 200, filtered.text[:200])
    analytics = call("GET", "/analytics/overview/", admin_token)
    check("analytics overview 200", analytics.status_code == 200, analytics.text[:200])

    print("2. Worker management (dedicated smoke worker, clean start)")
    suffix = random.randint(6000000000, 6999999999)
    smoke_phone = f"+91{suffix}"
    created = call("POST", "/staff/workers/", admin_token, json={
        "full_name": "Smoke Worker", "phone": smoke_phone, "password": "SmokeWorker!82", "profession": "Plumber",
    })
    check("create worker ID", created.status_code == 201, created.text[:200])
    smoke_worker = created.json()["data"]
    check("new worker starts clean", smoke_worker["rating_score"] == 0.0 and smoke_worker["on_time_completions"] == 0
          and smoke_worker["total_completed"] == 0 and smoke_worker["active_jobs_count"] == 0)
    duplicate = call("POST", "/staff/workers/", admin_token, json={
        "full_name": "Duplicate", "phone": smoke_phone, "password": "SmokeWorker!82", "profession": "Plumber",
    })
    check("duplicate phone rejected", duplicate.status_code == 400)

    print("3. Eligible workers: prefix filter + threshold + rating sort")
    eligible = call("GET", "/staff/workers/eligible/?q=p", admin_token)
    check("eligible endpoint 200", eligible.status_code == 200)
    pool = eligible.json()["data"]
    check("threshold present", pool["threshold"] >= 3 and pool["threshold"] % 3 == 0)
    check("prefix filter p → Plumber only", all(w["profession"].lower().startswith("p") or w["full_name"].lower().startswith("p") for w in pool["workers"]))
    scores = [w["rating_score"] for w in pool["workers"]]
    check("rating-sorted descending", scores == sorted(scores, reverse=True))

    print("4. Citizen report + assignment")
    citizen_login = call("POST", "/auth/login/", json={"identifier": "+919876543210", "password": "demo1234"})
    check("demo citizen login", citizen_login.status_code == 200, citizen_login.text[:200])
    citizen_token = citizen_login.json()["data"]["access"]
    report = call("POST", "/complaints/", citizen_token, files={
        "title": (None, "Smoke test — live operations flow"),
        "description": (None, "Created by live_smoke_operations.py; removed automatically."),
        "category": (None, "WASTE"),
        "severity": (None, "2"),
        "latitude": (None, "22.572646382947293"),
        "longitude": (None, "88.36389512345678"),
        "address": (None, "Kalyani Smoke Lane"),
        "images": ("before.png", png_bytes((12, 59, 46)), "image/png"),
    })
    check("citizen report created (full-precision GPS)", report.status_code == 201, report.text[:300])
    complaint_id = report.json()["data"]["id"]
    check("GPS quantized to 7 decimals", report.json()["data"]["latitude"] == "22.5726464" and report.json()["data"]["longitude"] == "88.3638951",
          str(report.json()["data"].get("latitude")))

    assigned = call("POST", f"/complaints/{complaint_id}/assign-worker/", admin_token, json={
        "worker_id": smoke_worker["id"], "estimated_hours": 2,
    })
    check("assign worker with deadline", assigned.status_code == 200, assigned.text[:300])
    check("status ASSIGNED", assigned.json()["data"]["status"] == "ASSIGNED")
    check("deadline set", bool(assigned.json()["data"]["deadline_at"]))

    blocked_delete = call("DELETE", f"/staff/workers/{smoke_worker['id']}/", admin_token)
    check("delete blocked while jobs active", blocked_delete.status_code == 400)

    print("5. Worker portal + completion")
    worker_login = call("POST", "/staff/login/", json={"phone": smoke_phone, "password": "SmokeWorker!82"})
    check("staff login (worker)", worker_login.status_code == 200, worker_login.text[:200])
    worker_payload = worker_login.json()["data"]["user"]
    check("worker role + profession", worker_payload["role"] == "WORKER" and worker_payload["worker_profile"]["profession"] == "Plumber")
    worker_token = worker_login.json()["data"]["access"]

    tasks = call("GET", "/worker/tasks/", worker_token)
    check("worker task feed", tasks.status_code == 200 and any(t["id"] == complaint_id for t in tasks.json()["data"]))
    task = next(t for t in tasks.json()["data"] if t["id"] == complaint_id)
    check("before photo visible to worker", len(task["photos"]) >= 1)

    no_photo = call("POST", f"/worker/tasks/{complaint_id}/complete/", worker_token, data={"notes": "done"})
    check("completion without after photo rejected", no_photo.status_code == 400)
    completed = call("POST", f"/worker/tasks/{complaint_id}/complete/", worker_token, files={
        "after_photo": ("after.png", png_bytes((255, 186, 0)), "image/png"),
        "notes": (None, "Smoke cleanup finished."),
    })
    check("completion with after photo", completed.status_code == 200, completed.text[:300])
    check("status PENDING_VERIFICATION", completed.json()["data"]["status"] == "PENDING_VERIFICATION")

    print("6. Admin verification + approval")
    queue = call("GET", "/complaints/worker-reports/", admin_token)
    check("verification queue", queue.status_code == 200 and any(c["id"] == complaint_id for c in queue.json()["data"]))
    entry = next(c for c in queue.json()["data"] if c["id"] == complaint_id)
    check("before + after photos in queue", bool(entry["photos"]) and bool(entry["after_photo_url"]))

    approved = call("POST", f"/complaints/{complaint_id}/approve/", admin_token, json={"notes": "Smoke verified."})
    check("approve & mark done", approved.status_code == 200, approved.text[:300])
    check("on_time evaluated", approved.json()["data"]["on_time"] is True)
    check("status RESOLVED", approved.json()["data"]["complaint"]["status"] == "RESOLVED")

    roster = call("GET", "/staff/workers/", admin_token)
    updated_worker = next(w for w in roster.json()["data"] if w["id"] == smoke_worker["id"])
    check("worker rating accumulated +1.0", abs(updated_worker["rating_score"] - 1.0) < 0.001,
          f"0.0 → {updated_worker['rating_score']}")
    check("on-time count 1/1", updated_worker["on_time_completions"] == 1 and updated_worker["total_completed"] == 1)

    print("7. Citizen notification")
    inbox = call("GET", "/notifications/citizen/", citizen_token)
    check("citizen inbox 200", inbox.status_code == 200)
    notifications = inbox.json()["data"]["notifications"]
    match = next((n for n in notifications if n["complaint_id"] == complaint_id), None)
    check("Done notification delivered", match is not None and "marked Done" in match["message"])
    check("unread badge count", inbox.json()["data"]["unread_count"] >= 1)
    marked = call("POST", f"/notifications/citizen/{match['id']}/read/", citizen_token)
    check("mark-as-read", marked.status_code == 200)

    print("8. Cleanup (soft-delete smoke report, delete smoke worker)")
    deleted_report = call("DELETE", f"/complaints/{complaint_id}/", citizen_token)
    check("smoke report soft-deleted", deleted_report.status_code in (200, 204))
    deleted_worker = call("DELETE", f"/staff/workers/{smoke_worker['id']}/", admin_token)
    check("smoke worker deleted", deleted_worker.status_code == 204, deleted_worker.text[:200])
    roster = call("GET", "/staff/workers/", admin_token)
    check("no smoke rows remain", all(w["id"] != smoke_worker["id"] for w in roster.json()["data"]))

    print(f"\nALL {len(PASSED)} LIVE CHECKS PASSED ✔")


if __name__ == "__main__":
    main()