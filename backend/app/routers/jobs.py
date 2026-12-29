"""Job posting CRUD routes."""

import logging
import time
from typing import Any, Dict, List

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pymongo import DESCENDING, ReturnDocument

from app import store
from app.database import get_db, is_db_connected, serialize_doc, to_object_id, utc_now

logger = logging.getLogger(__name__)
router = APIRouter()

VALID_JOB_STATUSES = {"open", "closed", "draft"}


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"success": False, "message": message})


async def _read_json(request: Request) -> Dict[str, Any]:
    try:
        body = await request.json()
        return body if isinstance(body, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


def _format_requirements(value: Any) -> List[str]:
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    if isinstance(value, str):
        return [r.strip() for r in value.split(",") if r.strip()]
    return []


@router.get("")
@router.get("/")
async def get_jobs():
    try:
        if is_db_connected():
            db = get_db()
            docs = list(db.jobs.find().sort("createdAt", DESCENDING))
            jobs = serialize_doc(docs)
            return {"success": True, "count": len(jobs), "data": jobs}
        jobs = serialize_doc(store.jobs)
        return {"success": True, "count": len(jobs), "data": jobs}
    except Exception as exc:  # noqa: BLE001
        return _error(500, str(exc))


@router.post("")
@router.post("/")
async def create_job(request: Request):
    try:
        body = await _read_json(request)
        title = str(body.get("title") or "").strip()
        description = str(body.get("description") or "").strip()

        if not title:
            return _error(400, "Job title is required.")
        if not description:
            return _error(400, "Job description is required.")

        now = utc_now()
        location = str(body.get("location") or "").strip() or "Remote"
        job_data = {
            "title": title,
            "department": str(body.get("department") or "").strip(),
            "description": description,
            "requirements": _format_requirements(body.get("requirements")),
            "experienceRequired": str(body.get("experienceRequired") or "").strip(),
            "education": str(body.get("education") or "").strip(),
            "employmentType": str(body.get("employmentType") or "").strip(),
            "location": location,
            "status": "open",
            "createdAt": now,
            "updatedAt": now,
        }

        if is_db_connected():
            db = get_db()
            res = db.jobs.insert_one(job_data)
            job_data["_id"] = res.inserted_id
            return JSONResponse(
                status_code=201,
                content={
                    "success": True,
                    "message": "Job posted successfully!",
                    "data": serialize_doc(job_data),
                },
            )

        job_data["_id"] = f"job_{int(time.time() * 1000)}"
        store.jobs.insert(0, job_data)
        return JSONResponse(
            status_code=201,
            content={
                "success": True,
                "message": "Job posted successfully!",
                "data": serialize_doc(job_data),
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.error("Error creating job: %s", exc)
        return _error(500, str(exc) or "Server error creating job posting.")


@router.put("/{job_id}")
async def update_job(job_id: str, request: Request):
    try:
        body = await _read_json(request)
        updates = dict(body)
        updates.pop("_id", None)
        updates.pop("id", None)
        if "requirements" in updates and isinstance(updates["requirements"], str):
            updates["requirements"] = _format_requirements(updates["requirements"])
        if "status" in updates and updates["status"] not in VALID_JOB_STATUSES:
            return _error(400, "Invalid job status.")
        updates["updatedAt"] = utc_now()

        if is_db_connected():
            db = get_db()
            oid = to_object_id(job_id)
            if not oid:
                return _error(404, "Job posting not found.")
            job = db.jobs.find_one_and_update(
                {"_id": oid},
                {"$set": updates},
                return_document=ReturnDocument.AFTER,
            )
            if not job:
                return _error(404, "Job posting not found.")
            return {"success": True, "data": serialize_doc(job)}

        for idx, item in enumerate(store.jobs):
            if str(item.get("_id")) == str(job_id):
                store.jobs[idx] = {**item, **updates}
                return {"success": True, "data": serialize_doc(store.jobs[idx])}
        return _error(404, "Job posting not found.")
    except Exception as exc:  # noqa: BLE001
        return _error(500, str(exc))


@router.patch("/{job_id}/status")
async def update_job_status(job_id: str, request: Request):
    try:
        body = await _read_json(request)
        status = body.get("status")
        if status not in VALID_JOB_STATUSES:
            return _error(400, "Invalid job status.")

        if is_db_connected():
            db = get_db()
            oid = to_object_id(job_id)
            if not oid:
                return _error(404, "Job posting not found.")
            job = db.jobs.find_one_and_update(
                {"_id": oid},
                {"$set": {"status": status, "updatedAt": utc_now()}},
                return_document=ReturnDocument.AFTER,
            )
            if not job:
                return _error(404, "Job posting not found.")
            return {"success": True, "data": serialize_doc(job)}

        for item in store.jobs:
            if str(item.get("_id")) == str(job_id):
                item["status"] = status
                item["updatedAt"] = utc_now()
                return {"success": True, "data": serialize_doc(item)}
        return _error(404, "Job posting not found.")
    except Exception as exc:  # noqa: BLE001
        return _error(500, str(exc))


@router.delete("/{job_id}")
async def delete_job(job_id: str):
    try:
        deleted_job = None
        if is_db_connected():
            db = get_db()
            oid = to_object_id(job_id)
            if oid:
                deleted_job = db.jobs.find_one_and_delete({"_id": oid})
        else:
            for idx, item in enumerate(store.jobs):
                if str(item.get("_id")) == str(job_id):
                    deleted_job = store.jobs.pop(idx)
                    break

        if not deleted_job:
            return _error(404, "Job posting not found.")

        return {
            "success": True,
            "message": "Job posting deleted successfully.",
            "data": serialize_doc(deleted_job),
        }
    except Exception as exc:  # noqa: BLE001
        logger.error("Error deleting job posting: %s", exc)
        return _error(500, str(exc))
