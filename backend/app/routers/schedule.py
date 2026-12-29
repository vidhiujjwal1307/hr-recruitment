"""Interview scheduling routes."""

import logging
import time
from typing import Any, Dict

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pymongo import ASCENDING, ReturnDocument

from app import store
from app.database import (
    get_db,
    is_db_connected,
    parse_iso_datetime,
    populate_interview,
    serialize_doc,
    to_object_id,
    utc_now,
)

logger = logging.getLogger(__name__)
router = APIRouter()

VALID_INTERVIEW_STATUSES = {"scheduled", "in_progress", "completed", "cancelled"}


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"success": False, "message": message})


async def _read_json(request: Request) -> Dict[str, Any]:
    try:
        body = await request.json()
        return body if isinstance(body, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


@router.get("")
@router.get("/")
async def get_interviews():
    try:
        if not is_db_connected():
            sorted_list = sorted(
                store.interviews,
                key=lambda item: str(item.get("scheduledDate") or ""),
            )
            data = serialize_doc(sorted_list)
            return {"success": True, "count": len(data), "data": data}
        db = get_db()
        docs = list(db.interviews.find().sort("scheduledDate", ASCENDING))
        data = [populate_interview(doc, db) for doc in docs]
        return {"success": True, "count": len(data), "data": data}
    except Exception as exc:  # noqa: BLE001
        return _error(500, str(exc) or "Could not load interviews.")


@router.patch("/{interview_id}/status")
async def update_interview_status(interview_id: str, request: Request):
    try:
        body = await _read_json(request)
        status = body.get("status")
        if status not in VALID_INTERVIEW_STATUSES:
            return _error(400, "Invalid interview status.")

        if not is_db_connected():
            for item in store.interviews:
                if str(item.get("_id")) == str(interview_id):
                    item["status"] = status
                    item["updatedAt"] = utc_now()
                    return {"success": True, "data": serialize_doc(item)}
            return _error(404, "Interview not found.")

        oid = to_object_id(interview_id)
        if not oid:
            return _error(404, "Interview not found.")
        db = get_db()
        doc = db.interviews.find_one_and_update(
            {"_id": oid},
            {"$set": {"status": status, "updatedAt": utc_now()}},
            return_document=ReturnDocument.AFTER,
        )
        if not doc:
            return _error(404, "Interview not found.")
        return {"success": True, "data": populate_interview(doc, db)}
    except Exception as exc:  # noqa: BLE001
        return _error(500, str(exc) or "Could not update interview.")


@router.put("/{interview_id}")
async def reschedule_interview(interview_id: str, request: Request):
    try:
        body = await _read_json(request)
        scheduled_date_raw = body.get("scheduledDate")
        interviewer_email = str(body.get("interviewerEmail") or "").strip()

        if not scheduled_date_raw:
            return _error(400, "A new interview date and time are required.")
        parsed_date = parse_iso_datetime(scheduled_date_raw)
        if parsed_date is None:
            return _error(400, "Invalid interview date.")

        if not is_db_connected():
            for item in store.interviews:
                if str(item.get("_id")) == str(interview_id):
                    item["scheduledDate"] = parsed_date
                    item["interviewerEmail"] = interviewer_email
                    item["updatedAt"] = utc_now()
                    return {"success": True, "data": serialize_doc(item)}
            return _error(404, "Interview not found.")

        oid = to_object_id(interview_id)
        if not oid:
            return _error(404, "Interview not found.")
        db = get_db()
        doc = db.interviews.find_one_and_update(
            {"_id": oid},
            {
                "$set": {
                    "scheduledDate": parsed_date,
                    "interviewerEmail": interviewer_email,
                    "updatedAt": utc_now(),
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        if not doc:
            return _error(404, "Interview not found.")

        return {"success": True, "data": populate_interview(doc, db)}
    except Exception as exc:  # noqa: BLE001
        return _error(500, str(exc) or "Could not reschedule interview.")


async def handle_schedule(request: Request):
    try:
        body = await _read_json(request)
        candidate_id = body.get("candidateId")
        job_id = body.get("jobId")
        scheduled_date_raw = body.get("scheduledDate")
        interviewer_email = str(body.get("interviewerEmail") or "").strip()
        candidate_email = body.get("candidateEmail")
        questions = body.get("questions") if isinstance(body.get("questions"), list) else []
        interview_type = body.get("interviewType") or "Technical Interview"
        notes = str(body.get("notes") or "").strip()
        try:
            duration_minutes = int(body.get("durationMinutes") or 30)
        except (TypeError, ValueError):
            duration_minutes = 30
        duration_minutes = max(5, min(240, duration_minutes))

        if not candidate_id or not job_id:
            return _error(400, "A valid candidate and job are required.")
        if not scheduled_date_raw:
            return _error(400, "Scheduled date and time are required.")

        parsed_date = parse_iso_datetime(scheduled_date_raw)
        if parsed_date is None:
            return _error(400, "Invalid interview date.")
        if parsed_date <= utc_now():
            return _error(400, "Interview date must be in the future.")

        now = utc_now()
        if not is_db_connected():
            candidate = next(
                (c for c in store.candidates if str(c.get("_id")) == str(candidate_id)),
                None,
            )
            job = next(
                (j for j in store.jobs if str(j.get("_id")) == str(job_id)),
                None,
            )
            if not candidate:
                return _error(404, "Candidate not found.")
            if not job:
                return _error(404, "Job not found.")
            interview = {
                "_id": f"interview_{int(time.time() * 1000)}",
                "candidateId": candidate,
                "jobId": job,
                "scheduledDate": parsed_date,
                "interviewerEmail": interviewer_email,
                "questions": questions,
                "interviewType": interview_type,
                "durationMinutes": duration_minutes,
                "notes": notes,
                "status": "scheduled",
                "createdAt": now,
                "updatedAt": now,
            }
            store.interviews.insert(0, interview)
            candidate["status"] = "Interview"
            return JSONResponse(
                status_code=201,
                content={
                    "success": True,
                    "message": "Interview scheduled successfully!",
                    "data": serialize_doc(interview),
                },
            )

        cand_oid = to_object_id(candidate_id)
        job_oid = to_object_id(job_id)
        if not cand_oid or not job_oid:
            return _error(400, "A valid candidate and job are required.")

        db = get_db()
        candidate = db.candidates.find_one({"_id": cand_oid}, {"resumeFile.data": 0})
        job = db.jobs.find_one({"_id": job_oid})
        if not candidate:
            return _error(404, "Candidate not found.")
        if not job:
            return _error(404, "Job not found.")

        interview_doc = {
            "candidateId": cand_oid,
            "jobId": job_oid,
            "scheduledDate": parsed_date,
            "interviewerEmail": interviewer_email,
            "questions": questions,
            "interviewType": interview_type,
            "durationMinutes": duration_minutes,
            "notes": notes,
            "status": "scheduled",
            "createdAt": now,
            "updatedAt": now,
        }
        db.candidates.update_one(
            {"_id": cand_oid},
            {"$set": {"status": "Interview Scheduled", "updatedAt": now}},
        )
        res = db.interviews.insert_one(interview_doc)
        interview_doc["_id"] = res.inserted_id
        populated = populate_interview(interview_doc, db)

        return JSONResponse(
            status_code=201,
            content={
                "success": True,
                "message": "Interview scheduled successfully!",
                "data": populated,
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.error("Error scheduling interview: %s", exc)
        return _error(500, str(exc) or "Could not schedule interview.")


router.add_api_route("", handle_schedule, methods=["POST"])
router.add_api_route("/", handle_schedule, methods=["POST"])
router.add_api_route("/schedule-interview", handle_schedule, methods=["POST"])
