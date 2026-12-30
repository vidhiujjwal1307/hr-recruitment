"""Resume upload, candidate management, RAG Q&A, and recruitment analytics routes."""

import json
import logging
import random
import re
import string
import time
from typing import Any, Dict, List, Optional

from bson import Binary
from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.responses import JSONResponse, Response
from pymongo import DESCENDING, ReturnDocument

from app import store
from app.database import (
    get_db,
    is_db_connected,
    populate_candidate_applied_job,
    populate_interview,
    serialize_doc,
    to_object_id,
    utc_now,
)
from app.services.llm_client import call_llm
from app.services.matcher import match_candidate_to_job
from app.services.resume_parser import parse_resume

logger = logging.getLogger(__name__)
router = APIRouter()

ALLOWED_RESUME_MIME = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
MAX_RESUME_BYTES = 10 * 1024 * 1024
MAX_BULK_FILES = 15

VALID_STATUSES = [
    "Applied",
    "Screened",
    "Interview",
    "Offered",
    "Rejected",
    "Shortlisted",
    "Interview Scheduled",
    "Selected",
]

STATUS_NORMALIZATION = {
    "Shortlisted": "Screened",
    "Interview Scheduled": "Interview",
    "Selected": "Offered",
}

PHONE_REGEX = re.compile(r"(?:\+?\d[\d\s().-]{7,}\d)")


def _error(status: int, message: str, extra: Optional[Dict[str, Any]] = None) -> JSONResponse:
    content: Dict[str, Any] = {"success": False, "message": message}
    if extra:
        content.update(extra)
    return JSONResponse(status_code=status, content=content)


async def _read_json(request: Request) -> Dict[str, Any]:
    try:
        body = await request.json()
        return body if isinstance(body, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


def _is_valid_resume_file(upload: UploadFile) -> bool:
    name = (upload.filename or "").lower()
    content_type = (upload.content_type or "").lower()
    return content_type in ALLOWED_RESUME_MIME or name.endswith(".pdf") or name.endswith(".docx")


def _random_suffix(length: int = 4) -> str:
    return "".join(random.choices(string.ascii_lowercase + string.digits, k=length))


async def handle_upload(
    resume: Optional[UploadFile] = File(default=None),
    jobId: Optional[str] = Form(default=None),
):
    try:
        if resume is None:
            return _error(400, "Please upload a valid PDF resume file.")
        if not _is_valid_resume_file(resume):
            return _error(400, "Only PDF and DOCX files are allowed!")

        file_bytes = await resume.read()
        if len(file_bytes) > MAX_RESUME_BYTES:
            return _error(400, "File too large")

        mime_type = resume.content_type or "application/pdf"
        filename = resume.filename or "resume.pdf"
        parsed_data = parse_resume(file_bytes, mime_type, filename)

        if not parsed_data.get("phone") and parsed_data.get("rawText"):
            phone_match = PHONE_REGEX.search(parsed_data["rawText"])
            if phone_match:
                parsed_data["phone"] = phone_match.group(0).strip()

        selected_job = None
        if jobId:
            if is_db_connected():
                oid = to_object_id(jobId)
                if oid:
                    selected_job = get_db().jobs.find_one({"_id": oid})
            else:
                selected_job = next(
                    (j for j in store.jobs if str(j.get("_id")) == str(jobId)),
                    None,
                )

        now = utc_now()
        if is_db_connected():
            db = get_db()
            candidate_doc: Dict[str, Any] = {
                "name": parsed_data["name"],
                "email": parsed_data["email"],
                "phone": parsed_data.get("phone", ""),
                "yearsExperience": None,
                "coverLetter": "",
                "notes": [],
                "source": "import",
                "appliedJob": selected_job["_id"] if selected_job else None,
                "skills": parsed_data["skills"],
                "experience": parsed_data["experience"],
                "education": parsed_data["education"],
                "rawText": parsed_data["rawText"],
                "resumeFileName": filename,
                "resumeFile": {"data": Binary(file_bytes), "contentType": mime_type},
                "status": "Applied",
                "createdAt": now,
                "updatedAt": now,
            }
            if selected_job:
                match = match_candidate_to_job(candidate_doc, selected_job)
                candidate_doc["match"] = {
                    "score": match.get("matchScore"),
                    "summary": match.get("summary", ""),
                    "reasons": match.get("reasons", []),
                    "matchedSkills": match.get("matchedSkills", []),
                    "missingSkills": match.get("missingSkills", []),
                    "strengths": [],
                    "areasToVerify": [],
                    "jobId": selected_job["_id"],
                }
            res = db.candidates.insert_one(candidate_doc)
            candidate_doc["_id"] = res.inserted_id
            saved_candidate = serialize_doc(candidate_doc)
        else:
            saved_raw: Dict[str, Any] = {
                "_id": f"cand_{int(time.time() * 1000)}_{_random_suffix()}",
                "name": parsed_data["name"],
                "email": parsed_data["email"],
                "phone": parsed_data.get("phone", ""),
                "appliedJob": selected_job["_id"] if selected_job else None,
                "skills": parsed_data["skills"],
                "experience": parsed_data["experience"],
                "education": parsed_data["education"],
                "rawText": parsed_data["rawText"],
                "resumeFileName": filename,
                "source": "import",
                "status": "Applied",
                "createdAt": now,
                "updatedAt": now,
            }
            if selected_job:
                match = match_candidate_to_job(saved_raw, selected_job)
                saved_raw["match"] = {
                    "score": match.get("matchScore"),
                    "summary": match.get("summary", ""),
                    "reasons": match.get("reasons", []),
                    "matchedSkills": match.get("matchedSkills", []),
                    "missingSkills": match.get("missingSkills", []),
                    "jobId": selected_job["_id"],
                }
            store.candidates.insert(0, saved_raw)
            saved_candidate = serialize_doc(saved_raw)

        return JSONResponse(
            status_code=201,
            content={
                "success": True,
                "message": "Resume parsed and candidate saved successfully.",
                "data": saved_candidate,
                "match": saved_candidate.get("match") or None,
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.error("Error handling resume upload: %s", exc)
        return _error(500, "Failed to parse and save resume.", {"error": str(exc)})


async def handle_bulk_upload(resumes: List[UploadFile] = File(default=[])):
    try:
        if not resumes:
            return _error(400, "Please upload at least one valid PDF resume file.")
        if len(resumes) > MAX_BULK_FILES:
            return _error(400, f"Too many files. Maximum is {MAX_BULK_FILES}.")

        results = []
        errors = []
        for upload in resumes:
            fname = upload.filename or "resume.pdf"
            try:
                if not _is_valid_resume_file(upload):
                    raise ValueError("Only PDF and DOCX files are allowed!")
                file_bytes = await upload.read()
                if len(file_bytes) > MAX_RESUME_BYTES:
                    raise ValueError("File too large")
                parsed_data = parse_resume(
                    file_bytes,
                    upload.content_type or "application/pdf",
                    fname,
                )
                now = utc_now()
                if is_db_connected():
                    db = get_db()
                    cand_doc: Dict[str, Any] = {
                        "name": parsed_data["name"],
                        "email": parsed_data["email"],
                        "phone": parsed_data.get("phone", ""),
                        "skills": parsed_data["skills"],
                        "experience": parsed_data["experience"],
                        "education": parsed_data["education"],
                        "rawText": parsed_data["rawText"],
                        "resumeFileName": fname,
                        "resumeFile": {
                            "data": Binary(file_bytes),
                            "contentType": upload.content_type or "application/pdf",
                        },
                        "source": "import",
                        "status": "Applied",
                        "createdAt": now,
                        "updatedAt": now,
                    }
                    res = db.candidates.insert_one(cand_doc)
                    cand_doc["_id"] = res.inserted_id
                    saved = serialize_doc(cand_doc)
                else:
                    saved_raw = {
                        "_id": f"cand_{int(time.time() * 1000)}_{_random_suffix()}",
                        "name": parsed_data["name"],
                        "email": parsed_data["email"],
                        "skills": parsed_data["skills"],
                        "experience": parsed_data["experience"],
                        "education": parsed_data["education"],
                        "rawText": parsed_data["rawText"],
                        "status": "Applied",
                        "createdAt": now,
                        "updatedAt": now,
                    }
                    store.candidates.insert(0, saved_raw)
                    saved = serialize_doc(saved_raw)

                results.append({"fileName": fname, "candidate": saved, "success": True})
            except Exception as file_err:  # noqa: BLE001
                logger.error("Error parsing bulk file %s: %s", fname, file_err)
                errors.append({"fileName": fname, "error": str(file_err), "success": False})

        return {
            "success": True,
            "message": f"Bulk processing complete. Successfully parsed {len(results)} of {len(resumes)} resumes.",
            "data": {
                "total": len(resumes),
                "successfulCount": len(results),
                "failedCount": len(errors),
                "results": results,
                "errors": errors,
            },
        }
    except Exception as exc:  # noqa: BLE001
        logger.error("Error handling bulk resume upload: %s", exc)
        return _error(500, "Failed to process bulk resume uploads.", {"error": str(exc)})


async def handle_get_candidates():
    try:
        if is_db_connected():
            db = get_db()
            docs = list(
                db.candidates.find({}, {"resumeFile.data": 0}).sort("createdAt", DESCENDING)
            )
            candidates = serialize_doc(docs)
            return {"success": True, "count": len(candidates), "data": candidates}
        candidates = serialize_doc(store.candidates)
        return {"success": True, "count": len(candidates), "data": candidates}
    except Exception as exc:  # noqa: BLE001
        return _error(500, str(exc))


async def handle_download_resume(candidate_id: str):
    try:
        if not is_db_connected():
            return _error(404, "Resume file unavailable.")
        oid = to_object_id(candidate_id)
        if not oid:
            return _error(404, "Resume file not found.")
        candidate = get_db().candidates.find_one(
            {"_id": oid},
            {"resumeFile": 1, "resumeFileName": 1},
        )
        resume_file = (candidate or {}).get("resumeFile") or {}
        data = resume_file.get("data")
        if not data:
            return _error(404, "Resume file not found.")
        content_type = resume_file.get("contentType") or "application/octet-stream"
        filename = (candidate or {}).get("resumeFileName") or "resume"
        return Response(
            content=bytes(data),
            media_type=content_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except Exception as exc:  # noqa: BLE001
        return _error(500, str(exc))


async def handle_update_status(candidate_id: str, request: Request):
    try:
        body = await _read_json(request)
        status = body.get("status")
        if status not in VALID_STATUSES:
            return _error(
                400,
                f"Invalid status '{status}'. Must be one of: {', '.join(VALID_STATUSES)}",
            )
        normalized = STATUS_NORMALIZATION.get(status, status)

        updated = None
        if is_db_connected():
            db = get_db()
            oid = to_object_id(candidate_id)
            if oid:
                updated = db.candidates.find_one_and_update(
                    {"_id": oid},
                    {"$set": {"status": normalized, "updatedAt": utc_now()}},
                    projection={"resumeFile.data": 0},
                    return_document=ReturnDocument.AFTER,
                )
        else:
            for item in store.candidates:
                if str(item.get("_id")) == str(candidate_id):
                    item["status"] = normalized
                    item["updatedAt"] = utc_now()
                    updated = item
                    break

        if not updated:
            return _error(404, "Candidate not found.")

        return {
            "success": True,
            "message": f"Candidate status updated to '{status}'.",
            "data": serialize_doc(updated),
        }
    except Exception as exc:  # noqa: BLE001
        logger.error("Error updating candidate status: %s", exc)
        return _error(500, str(exc))


async def handle_delete_candidate(candidate_id: str):
    try:
        deleted = None
        if is_db_connected():
            db = get_db()
            oid = to_object_id(candidate_id)
            if oid:
                deleted = db.candidates.find_one_and_delete(
                    {"_id": oid},
                    projection={"resumeFile.data": 0},
                )
        else:
            for idx, item in enumerate(store.candidates):
                if str(item.get("_id")) == str(candidate_id):
                    deleted = store.candidates.pop(idx)
                    break

        if not deleted:
            return _error(404, "Candidate not found.")

        return {
            "success": True,
            "message": "Candidate deleted successfully from database.",
            "data": serialize_doc(deleted),
        }
    except Exception as exc:  # noqa: BLE001
        logger.error("Error deleting candidate: %s", exc)
        return _error(500, str(exc))


async def handle_candidate_qa(request: Request):
    try:
        body = await _read_json(request)
        candidate_id = body.get("candidateId")
        question = body.get("question")
        if not candidate_id or not question:
            return _error(400, "Candidate ID and question are required.")

        candidate = None
        if is_db_connected():
            oid = to_object_id(candidate_id)
            if oid:
                candidate = get_db().candidates.find_one({"_id": oid}, {"resumeFile.data": 0})
        else:
            candidate = next(
                (c for c in store.candidates if str(c.get("_id")) == str(candidate_id)),
                None,
            )

        if not candidate:
            return _error(404, "Candidate not found.")

        skills = candidate.get("skills") if isinstance(candidate.get("skills"), list) else []
        experience = candidate.get("experience") if isinstance(candidate.get("experience"), list) else []
        education = candidate.get("education") if isinstance(candidate.get("education"), list) else []
        raw_text = candidate.get("rawText") or ""

        context_text = f"""
Candidate Name: {candidate.get('name', '')}
Email: {candidate.get('email', '')}
Status: {candidate.get('status') or 'Applied'}
Skills: {', '.join(str(s) for s in skills)}

Experience:
{json.dumps(experience, indent=2, default=str)}

Education:
{json.dumps(education, indent=2, default=str)}

Full Resume Text:
{raw_text or 'No raw text available.'}
"""

        system_prompt = """You are an expert HR recruitment assistant specializing in retrieval-augmented analysis (RAG) of candidate resumes.
Your goal is to answer the recruiter's question accurately, concisely, and objectively based STRICTLY on the candidate's resume and details provided in the context below.

Instructions:
1. Provide a direct, clear answer to the recruiter's question.
2. Cite relevant parts of their resume experience, skills, or education if applicable.
3. If the resume does not contain information to answer the question, state that clearly without guessing.
4. Keep formatting clean with bullet points where appropriate."""

        prompt = f"Context Resume Information:\n{context_text}\n\nRecruiter Question: {question}"

        answer = None
        try:
            answer = call_llm(prompt, system_prompt)
        except Exception as llm_err:  # noqa: BLE001
            logger.warning("[QA] LLM invocation failed, fallback response generated: %s", llm_err)

        if not answer:
            q_lower = str(question).lower()
            if "skill" in q_lower or "technolog" in q_lower:
                lines = "\n".join(f"- {s}" for s in skills) or "None listed."
                answer = f"**Skills Extracted from Resume:**\n{lines}"
            elif "experience" in q_lower or "work" in q_lower or "job" in q_lower:
                exp_lines = "\n".join(
                    f"- **{e.get('role') or e.get('title') or 'Role'}** at {e.get('company') or 'Company'} ({e.get('duration') or 'N/A'}): {e.get('description') or ''}"
                    for e in experience
                    if isinstance(e, dict)
                )
                answer = f"**Work Experience Summary:**\n{exp_lines or raw_text[:300]}"
            elif "education" in q_lower or "degree" in q_lower or "college" in q_lower:
                ed_lines = "\n".join(
                    f"- {ed.get('degree') or 'Degree'} from {ed.get('institution') or 'Institution'} ({ed.get('year') or 'N/A'})"
                    for ed in education
                    if isinstance(ed, dict)
                )
                answer = f"**Education:**\n{ed_lines or 'Not explicitly detailed.'}"
            else:
                answer = (
                    f"**Summary for {candidate.get('name', 'Candidate')}:**\n"
                    f"- Skills: {', '.join(str(s) for s in skills)}\n"
                    f'- Resume Snippet: "{raw_text[:250]}..."'
                )

        return {
            "success": True,
            "data": {
                "candidateId": candidate_id,
                "candidateName": candidate.get("name"),
                "question": question,
                "answer": answer,
                "timestamp": serialize_doc(utc_now()),
            },
        }
    except Exception as exc:  # noqa: BLE001
        logger.error("Error handling candidate Q&A: %s", exc)
        return _error(500, str(exc))


async def handle_get_analytics():
    try:
        candidate_list: List[Dict[str, Any]] = []
        job_list: List[Dict[str, Any]] = []
        interview_list: List[Dict[str, Any]] = []

        if is_db_connected():
            db = get_db()
            job_list = list(db.jobs.find())
            jobs_by_id = {str(j["_id"]): j for j in job_list}
            raw_candidates = list(db.candidates.find({}, {"resumeFile.data": 0}).sort("createdAt", DESCENDING))
            candidate_list = [populate_candidate_applied_job(c, jobs_by_id) for c in raw_candidates]
            raw_interviews = list(
                db.interviews.find(
                    {"status": {"$ne": "cancelled"}, "scheduledDate": {"$gte": utc_now()}}
                )
            )
            interview_list = [populate_interview(i, db) for i in raw_interviews]
        else:
            candidate_list = serialize_doc(store.candidates)
            job_list = serialize_doc(store.jobs)
            interview_list = serialize_doc(store.interviews)

        pipeline_counts = {
            "Applied": 0,
            "Shortlisted": 0,
            "Interview Scheduled": 0,
            "Selected": 0,
            "Rejected": 0,
        }
        skill_counts: Dict[str, int] = {}

        for cand in candidate_list:
            st = cand.get("status") or "Applied"
            normalized = (
                "Shortlisted" if st == "Screened"
                else "Interview Scheduled" if st == "Interview"
                else "Selected" if st == "Offered"
                else st
            )
            if normalized in pipeline_counts:
                pipeline_counts[normalized] += 1
            else:
                pipeline_counts["Applied"] += 1

            skills = cand.get("skills")
            if isinstance(skills, list):
                for skill in skills:
                    s = str(skill).strip()
                    if s:
                        skill_counts[s] = skill_counts.get(s, 0) + 1

        top_skills = sorted(
            [{"skill": k, "count": v} for k, v in skill_counts.items()],
            key=lambda x: x["count"],
            reverse=True,
        )[:10]

        def _applied_job_id(cand: Dict[str, Any]) -> str:
            aj = cand.get("appliedJob")
            if isinstance(aj, dict):
                return str(aj.get("_id") or "")
            return str(aj or "")

        active_jobs = [j for j in job_list if (j.get("status") or "open") != "closed"]
        active_job_postings = [
            {
                "id": str(j.get("_id")),
                "title": j.get("title", ""),
                "applicants": sum(1 for c in candidate_list if _applied_job_id(c) == str(j.get("_id"))),
                "shortlisted": sum(
                    1
                    for c in candidate_list
                    if _applied_job_id(c) == str(j.get("_id"))
                    and c.get("status") in ("Shortlisted", "Selected")
                ),
            }
            for j in active_jobs
        ]

        recent_candidates = [
            {
                "id": c.get("_id"),
                "name": c.get("name"),
                "email": c.get("email"),
                "appliedJob": (c.get("appliedJob") or {}).get("title", "")
                if isinstance(c.get("appliedJob"), dict)
                else "",
                "matchScore": (c.get("match") or {}).get("score") if isinstance(c.get("match"), dict) else None,
                "status": c.get("status") or "Applied",
                "skillsCount": len(c.get("skills") or []),
                "createdAt": c.get("createdAt"),
            }
            for c in candidate_list[:5]
        ]

        return {
            "success": True,
            "data": {
                "totalCandidates": len(candidate_list),
                "totalJobs": len(job_list),
                "activeJobs": len(active_jobs),
                "shortlistedCandidates": sum(
                    1 for c in candidate_list if c.get("status") in ("Shortlisted", "Selected")
                ),
                "upcomingInterviews": len(interview_list),
                "pipelineBreakdown": pipeline_counts,
                "topSkills": top_skills,
                "activeJobPostings": active_job_postings,
                "upcomingInterviewData": interview_list,
                "recentCandidates": recent_candidates,
            },
        }
    except Exception as exc:  # noqa: BLE001
        logger.error("Error fetching analytics data: %s", exc)
        return _error(500, str(exc))


# Route definitions supporting all path variations
router.add_api_route("/upload-resume", handle_upload, methods=["POST"])
router.add_api_route("/upload-bulk", handle_bulk_upload, methods=["POST"])
router.add_api_route("/upload", handle_upload, methods=["POST"])
router.add_api_route("/", handle_upload, methods=["POST"])
router.add_api_route("", handle_upload, methods=["POST"])

router.add_api_route("/candidates", handle_get_candidates, methods=["GET"])
router.add_api_route("/", handle_get_candidates, methods=["GET"])
router.add_api_route("", handle_get_candidates, methods=["GET"])

router.add_api_route("/candidates/{candidate_id}/resume", handle_download_resume, methods=["GET"])
router.add_api_route("/candidates/{candidate_id}/status", handle_update_status, methods=["PATCH"])
router.add_api_route("/{candidate_id}/status", handle_update_status, methods=["PATCH"])

router.add_api_route("/candidates/{candidate_id}", handle_delete_candidate, methods=["DELETE"])
router.add_api_route("/{candidate_id}", handle_delete_candidate, methods=["DELETE"])

router.add_api_route("/qa", handle_candidate_qa, methods=["POST"])
router.add_api_route("/candidate-qa", handle_candidate_qa, methods=["POST"])

router.add_api_route("/analytics", handle_get_analytics, methods=["GET"])
