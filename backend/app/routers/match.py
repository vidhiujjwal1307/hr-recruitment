"""Candidate-to-job matching routes."""

import logging
from typing import Any, Dict

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app import store
from app.database import get_db, is_db_connected, to_object_id, utc_now
from app.services.matcher import match_candidate_to_job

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


async def handle_match(request: Request):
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

        if not candidate and store.candidates:
            candidate = store.candidates[0]
        if not job and store.jobs:
            job = store.jobs[0]

        result = match_candidate_to_job(candidate, job)

        if is_db_connected() and candidate and candidate.get("_id"):
            db = get_db()
            db.candidates.update_one(
                {"_id": candidate["_id"]},
                {
                    "$set": {
                        "appliedJob": job["_id"] if job else candidate.get("appliedJob"),
                        "match": {
                            "score": result.get("matchScore"),
                            "summary": result.get("summary", ""),
                            "reasons": result.get("reasons", []),
                            "matchedSkills": result.get("matchedSkills", []),
                            "missingSkills": result.get("missingSkills", []),
                            "strengths": [],
                            "areasToVerify": [],
                            "jobId": job["_id"] if job else None,
                        },
                        "updatedAt": utc_now(),
                    }
                },
            )

        return {"success": True, "data": result}
    except Exception as exc:  # noqa: BLE001
        logger.error("Error running match: %s", exc)
        return _error(500, str(exc))


router.add_api_route("", handle_match, methods=["POST"])
router.add_api_route("/", handle_match, methods=["POST"])
router.add_api_route("/candidate", handle_match, methods=["POST"])
