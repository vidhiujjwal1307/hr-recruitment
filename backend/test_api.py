"""End-to-end verification suite for simplified HireSight FastAPI backend."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app import store  # noqa: E402
from app.auth_utils import hash_password, verify_password, sign_token, decode_token  # noqa: E402
from app.services.resume_parser import parse_resume  # noqa: E402


def reset_store():
    store.users.clear()
    store.candidates.clear()
    store.jobs.clear()
    store.interviews.clear()


def run_tests():
    reset_store()
    sample_pdf_bytes = (BACKEND_DIR / "sample_resume.pdf").read_bytes()

    # 1. Resume parser check
    parsed = parse_resume(sample_pdf_bytes, "application/pdf", "sample_resume.pdf")
    assert parsed["rawText"], "Expected text extracted from sample_resume.pdf"
    print("[PASS] parse_resume extracted", len(parsed["rawText"]), "chars,", len(parsed["skills"]), "skills")

    # 2. bcrypt + JWT check
    hashed = hash_password("SecurePass123!")
    assert verify_password("SecurePass123!", hashed)
    assert not verify_password("WrongPass!", hashed)
    tok = sign_token({"_id": "abc123", "email": "test@example.com"})
    decoded = decode_token(tok)
    assert decoded["userId"] == "abc123" and decoded["email"] == "test@example.com"
    print("[PASS] bcrypt hashing and JWT encode/decode")

    with TestClient(app) as client:
        # 3. Health & 404
        assert client.get("/api/health").json()["status"] == "ok"
        r = client.get("/api/video-interview/public/abc")
        assert r.status_code == 404
        r = client.post("/api/auth/google", json={"credential": "x"})
        assert r.status_code == 404
        r = client.post("/api/auth/demo")
        assert r.status_code == 404
        print("[PASS] Health check and removed endpoints return 404")

        # 4. Auth protection
        for method, path in [("GET", "/api/jobs"), ("GET", "/api/resume/candidates"), ("GET", "/api/schedule"), ("GET", "/api/auth/me")]:
            assert client.request(method, path).status_code == 401
        print("[PASS] Auth guards return 401")

        # 5. Signup -> duplicate -> login (wrong/right) -> me -> change-password -> login new password
        assert client.post("/api/auth/signup", json={"name": "", "email": "bad", "password": "123"}).status_code == 400
        r = client.post("/api/auth/signup", json={"name": "Vidhi", "email": "vidhi@example.com", "password": "password123"})
        assert r.status_code == 201 and r.json()["user"]["email"] == "vidhi@example.com"
        assert client.post("/api/auth/signup", json={"name": "Vidhi", "email": "vidhi@example.com", "password": "password123"}).status_code == 400
        assert client.post("/api/auth/login", json={"email": "vidhi@example.com", "password": "wrongpassword"}).status_code == 401

        r = client.post("/api/auth/login", json={"email": "vidhi@example.com", "password": "password123"})
        assert r.status_code == 200
        token = r.json()["token"]
        headers = {"Authorization": f"Bearer {token}"}

        r = client.get("/api/auth/me", headers=headers)
        assert r.status_code == 200 and r.json()["user"]["name"] == "Vidhi"

        assert client.put("/api/auth/change-password", json={"currentPassword": "wrong", "newPassword": "newpassword123"}, headers=headers).status_code == 401
        assert client.put("/api/auth/change-password", json={"currentPassword": "password123", "newPassword": "newpassword123"}, headers=headers).status_code == 200
        assert client.post("/api/auth/login", json={"email": "vidhi@example.com", "password": "newpassword123"}).status_code == 200
        print("[PASS] Signup, login, me, and change-password flow")

        # 6. Jobs CRUD
        r = client.post("/api/jobs", json={"title": "Python Engineer", "description": "FastAPI APIs", "requirements": "Python, FastAPI"}, headers=headers)
        assert r.status_code == 201
        job_id = r.json()["data"]["_id"]
        assert client.get("/api/jobs", headers=headers).json()["count"] == 1
        assert client.put(f"/api/jobs/{job_id}", json={"location": "Hybrid"}, headers=headers).status_code == 200
        assert client.patch(f"/api/jobs/{job_id}/status", json={"status": "open"}, headers=headers).status_code == 200
        print("[PASS] Jobs CRUD")

        # 7. Public apply + Resume upload + QA + Analytics
        r = client.post(
            f"/api/public/jobs/{job_id}/applications",
            data={"name": "Jane Doe", "email": "jane@example.com"},
            files={"resume": ("sample_resume.pdf", sample_pdf_bytes, "application/pdf")},
        )
        assert r.status_code == 201
        assert client.post(
            f"/api/public/jobs/{job_id}/applications",
            data={"name": "Jane Doe", "email": "jane@example.com"},
            files={"resume": ("sample_resume.pdf", sample_pdf_bytes, "application/pdf")},
        ).status_code == 409

        r = client.post(
            "/api/resume/upload-resume",
            data={"jobId": job_id},
            files={"resume": ("sample_resume.pdf", sample_pdf_bytes, "application/pdf")},
            headers=headers,
        )
        assert r.status_code == 201
        cand_id = r.json()["data"]["_id"]
        assert client.get("/api/resume/candidates", headers=headers).json()["count"] == 2
        assert client.patch(f"/api/resume/candidates/{cand_id}/status", json={"status": "Shortlisted"}, headers=headers).json()["data"]["status"] == "Screened"
        assert client.post("/api/resume/qa", json={"candidateId": cand_id, "question": "What are their skills?"}, headers=headers).status_code == 200
        analytics = client.get("/api/resume/analytics", headers=headers).json()["data"]
        assert analytics["totalCandidates"] == 2 and "totalVideoInterviews" not in analytics
        print("[PASS] Public applications, resume upload, status, QA, and analytics")

        # 8. Match & Questions
        assert client.post("/api/match", json={"candidateId": cand_id, "jobId": job_id}, headers=headers).status_code == 200
        assert len(client.post("/api/questions/generate", json={"candidateId": cand_id, "jobId": job_id}, headers=headers).json()["data"]["questions"]) > 0
        print("[PASS] Match and Questions")

        # 9. Schedule
        future_iso = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
        r = client.post("/api/schedule", json={"candidateId": cand_id, "jobId": job_id, "scheduledDate": future_iso}, headers=headers)
        assert r.status_code == 201
        int_id = r.json()["data"]["_id"]
        assert client.get("/api/schedule", headers=headers).json()["count"] == 1
        assert client.patch(f"/api/schedule/{int_id}/status", json={"status": "completed"}, headers=headers).status_code == 200
        assert client.put(f"/api/schedule/{int_id}", json={"scheduledDate": future_iso, "interviewerEmail": "hr@test.com"}, headers=headers).status_code == 200
        print("[PASS] Schedule routes")

        # 10. Deletes
        assert client.delete(f"/api/resume/candidates/{cand_id}", headers=headers).status_code == 200
        assert client.delete(f"/api/jobs/{job_id}", headers=headers).status_code == 200
        print("[PASS] Delete candidate and job")

    reset_store()
    print("\nALL SIMPLIFIED BACKEND TESTS PASSED.")


if __name__ == "__main__":
    run_tests()
