"""AI interview question generation routes."""

import logging
from typing import Any, Dict

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app import store
from app.database import get_db, is_db_connected, to_object_id
from app.services.question_generator import generate_interview_questions

logger = logging.getLogger(__name__)
router = APIRouter()


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"success": False, "message": message})


async def _read_json(request: Request) -> Dict[str, Any]:
    try:
        body = await request.json()
        return body if isinstance(body, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


async def handle_generate(request: Request):
    try:
        body = await _read_json(request)
        candidate_id = body.get("candidateId")
        job_id = body.get("jobId")

        candidate = None
        job = None

        if is_db_connected():
            db = get_db()
            if candidate_id:
                oid = to_object_id(candidate_id)
                if oid:
                    candidate = db.candidates.find_one({"_id": oid}, {"resumeFile.data": 0})
            if job_id:
                oid = to_object_id(job_id)
                if oid:
                    job = db.jobs.find_one({"_id": oid})

        if not candidate and candidate_id:
            candidate = next(
                (c for c in store.candidates if str(c.get("_id")) == str(candidate_id)),
                None,
            )
        if not job and job_id:
            job = next(
                (j for j in store.jobs if str(j.get("_id")) == str(job_id)),
                None,
            )

        if not candidate:
            candidate = {"name": "Candidate", "skills": ["Software Development"]}
        if not job:
            job = {"title": "Software Role", "requirements": []}

        questions = generate_interview_questions(candidate, job)
        return {
            "success": True,
            "data": {"candidateId": candidate_id, "jobId": job_id, "questions": questions},
        }
    except Exception as exc:  # noqa: BLE001
        logger.error("Error generating questions: %s", exc)
        return _error(500, str(exc))


router.add_api_route("/generate", handle_generate, methods=["POST"])
router.add_api_route("/generate-questions", handle_generate, methods=["POST"])
router.add_api_route("", handle_generate, methods=["POST"])
router.add_api_route("/", handle_generate, methods=["POST"])
