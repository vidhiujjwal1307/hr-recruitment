"""Public careers / job application routes (no auth required)."""

import logging
import re
import time
from typing import Any, Dict

from bson import Binary
from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import JSONResponse
from pymongo import DESCENDING

from app import store
from app.database import get_db, is_db_connected, serialize_doc, to_object_id, utc_now
from app.services.matcher import match_candidate_to_job
from app.services.resume_parser import parse_resume

logger = logging.getLogger(__name__)
router = APIRouter()

EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
ALLOWED_RESUME_MIME = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
MAX_RESUME_BYTES = 10 * 1024 * 1024

PUBLIC_JOB_PROJECTION = {
    "title": 1,
    "department": 1,
    "description": 1,
    "requirements": 1,
    "experienceRequired": 1,
    "education": 1,
    "employmentType": 1,
    "location": 1,
    "status": 1,
    "createdAt": 1,
}


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"success": False, "message": message})


def _is_valid_resume_file(upload: UploadFile) -> bool:
    name = (upload.filename or "").lower()
    content_type = (upload.content_type or "").lower()
    return content_type in ALLOWED_RESUME_MIME or name.endswith(".pdf") or name.endswith(".docx")


@router.get("/jobs")
async def get_public_jobs():
    try:
        if not is_db_connected():
            jobs = [j for j in store.jobs if (j.get("status") or "open") == "open"]
            return {"success": True, "data": serialize_doc(jobs)}
        db = get_db()
        docs = list(db.jobs.find({"status": "open"}, PUBLIC_JOB_PROJECTION).sort("createdAt", DESCENDING))
        return {"success": True, "data": serialize_doc(docs)}
    except Exception:  # noqa: BLE001
        return _error(500, "Unable to load public jobs.")


@router.get("/jobs/{job_id}")
async def get_public_job(job_id: str):
    try:
        if not is_db_connected():
            job = next(
                (j for j in store.jobs if str(j.get("_id")) == str(job_id) and (j.get("status") or "open") == "open"),
                None,
            )
            if not job:
                return _error(404, "Job not found or is no longer active.")
            return {"success": True, "data": serialize_doc(job)}
        oid = to_object_id(job_id)
        if not oid:
            return _error(404, "Job not found.")
        db = get_db()
        job = db.jobs.find_one({"_id": oid, "status": "open"}, PUBLIC_JOB_PROJECTION)
        if not job:
            return _error(404, "Job not found or is no longer active.")
        return {"success": True, "data": serialize_doc(job)}
    except Exception:  # noqa: BLE001
        return _error(500, "Unable to load job.")


@router.post("/jobs/{job_id}/applications")
async def submit_public_application(
    job_id: str,
    name: str = Form(default=""),
    email: str = Form(default=""),
    phone: str = Form(default=""),
    education: str = Form(default=""),
    yearsExperience: str = Form(default=""),
    coverLetter: str = Form(default=""),
    resume: UploadFile = File(default=None),
):
    try:
        if resume is None:
            return _error(400, "Name, email, and resume are required.")
        if not _is_valid_resume_file(resume):
            return _error(400, "Only PDF and DOCX files are allowed!")

        file_bytes = await resume.read()
        if len(file_bytes) > MAX_RESUME_BYTES:
            return _error(400, "File too large")

        if not is_db_connected():
            job = next(
                (j for j in store.jobs if str(j.get("_id")) == str(job_id) and (j.get("status") or "open") == "open"),
                None,
            )
        else:
            oid = to_object_id(job_id)
            if not oid:
                return _error(404, "Job not found.")
            db = get_db()
            job = db.jobs.find_one({"_id": oid, "status": "open"})

        if not job:
            return _error(404, "Job not found or is no longer active.")

        clean_name = name.strip()
        clean_email = email.strip().lower()
        clean_phone = phone.strip()
        clean_education = education.strip()
        clean_cover = coverLetter.strip()

        years_exp = None
        if yearsExperience != "":
            try:
                years_exp = float(yearsExperience)
                if years_exp < 0:
                    return _error(400, "Years of experience must be a positive number.")
                if years_exp == int(years_exp):
                    years_exp = int(years_exp)
            except ValueError:
                return _error(400, "Years of experience must be a positive number.")

        if not clean_name or not clean_email or not file_bytes:
            return _error(400, "Name, email, and resume are required.")
        if not EMAIL_PATTERN.match(clean_email):
            return _error(400, "Please enter a valid email address.")

        mime_type = resume.content_type or "application/pdf"
        filename = resume.filename or "resume.pdf"
        parsed = parse_resume(file_bytes, mime_type, filename)

        now = utc_now()
        cand_education = (
            [{"institution": "", "degree": clean_education, "year": ""}]
            if clean_education
            else parsed.get("education", [])
        )

        if not is_db_connected():
            existing = next(
                (c for c in store.candidates if c.get("email") == clean_email and str(c.get("appliedJob")) == str(job["_id"])),
                None,
            )
            if existing:
                return _error(409, "An application with this email already exists for this job.")

            candidate: Dict[str, Any] = {
                "_id": f"cand_{int(time.time() * 1000)}",
                "name": clean_name or parsed.get("name"),
                "email": clean_email,
                "phone": clean_phone or parsed.get("phone") or "",
                "yearsExperience": years_exp,
                "coverLetter": clean_cover,
                "notes": [],
                "education": cand_education,
                "experience": parsed.get("experience", []),
                "skills": parsed.get("skills", []),
                "rawText": parsed.get("rawText", ""),
                "appliedJob": job["_id"],
                "resumeFileName": filename,
                "source": "public",
                "status": "Applied",
                "createdAt": now,
                "updatedAt": now,
            }
            evaluation = match_candidate_to_job(candidate, job)
            candidate["match"] = {
                "score": evaluation.get("matchScore"),
                "summary": evaluation.get("summary", ""),
                "reasons": evaluation.get("reasons", []),
                "matchedSkills": evaluation.get("matchedSkills", []),
                "missingSkills": evaluation.get("missingSkills", []),
                "strengths": evaluation.get("strengths", []),
                "areasToVerify": evaluation.get("areasToVerify", []),
                "jobId": job["_id"],
            }
            store.candidates.insert(0, candidate)
            return JSONResponse(
                status_code=201,
                content={
                    "success": True,
                    "message": "Application submitted successfully.",
                    "data": {"candidateId": str(candidate["_id"])},
                },
            )

        db = get_db()
        existing = db.candidates.find_one({"email": clean_email, "appliedJob": job["_id"]})
        if existing:
            return _error(409, "An application with this email already exists for this job.")

        candidate_doc: Dict[str, Any] = {
            "name": clean_name or parsed.get("name"),
            "email": clean_email,
            "phone": clean_phone or parsed.get("phone") or "",
            "yearsExperience": years_exp,
            "coverLetter": clean_cover,
            "notes": [],
            "education": cand_education,
            "experience": parsed.get("experience", []),
            "skills": parsed.get("skills", []),
            "rawText": parsed.get("rawText", ""),
            "appliedJob": job["_id"],
            "resumeFileName": filename,
            "resumeFile": {"data": Binary(file_bytes), "contentType": mime_type},
            "source": "public",
            "status": "Applied",
            "createdAt": now,
            "updatedAt": now,
        }
        evaluation = match_candidate_to_job(candidate_doc, job)
        candidate_doc["match"] = {
            "score": evaluation.get("matchScore"),
            "summary": evaluation.get("summary", ""),
            "reasons": evaluation.get("reasons", []),
            "matchedSkills": evaluation.get("matchedSkills", []),
            "missingSkills": evaluation.get("missingSkills", []),
            "strengths": evaluation.get("strengths", []),
            "areasToVerify": evaluation.get("areasToVerify", []),
            "jobId": job["_id"],
        }
        result = db.candidates.insert_one(candidate_doc)
        return JSONResponse(
            status_code=201,
            content={
                "success": True,
                "message": "Application submitted successfully.",
                "data": {"candidateId": str(result.inserted_id)},
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.error("Public application error: %s", exc)
        return _error(500, "Unable to submit application.")
