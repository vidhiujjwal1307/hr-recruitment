"""Candidate-to-job matching using LLM evaluation with skill-overlap fallback."""

import json
import logging
import math
import re
from typing import Any, Dict, List, Optional

from app.services.llm_client import call_llm

logger = logging.getLogger(__name__)


def _strip_code_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\n?", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"```$", "", cleaned)
        cleaned = cleaned.strip()
    return cleaned


def match_candidate_to_job(
    candidate: Optional[Dict[str, Any]],
    job: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    """Match a candidate against job requirements and return score & explanation."""
    if not candidate or not job:
        return {
            "matchScore": 50,
            "summary": "Insufficient data available to compute detailed match score.",
            "reasons": ["Candidate profile or job details missing."],
        }

    raw_cand_skills = candidate.get("skills") or []
    raw_job_reqs = job.get("requirements") or []
    candidate_skills: List[str] = [str(s).lower() for s in raw_cand_skills]
    job_reqs: List[str] = [str(r).lower() for r in raw_job_reqs]

    matched_skills = [
        req for req in job_reqs
        if any(skill in req or req in skill for skill in candidate_skills)
    ]
    missing_skills = [req for req in job_reqs if req not in matched_skills]

    if job_reqs:
        calculated_score = round((len(matched_skills) / len(job_reqs)) * 100)
    else:
        calculated_score = 75

    if calculated_score < 45 and candidate_skills:
        calculated_score = 60
    if calculated_score > 98:
        calculated_score = 98

    prompt = f"""You are an AI recruitment expert evaluating candidate fit.
Candidate: {candidate.get('name', '')}
Skills: {', '.join(str(s) for s in raw_cand_skills) if raw_cand_skills else 'None specified'}
Experience: {json.dumps(candidate.get('experience') or [], default=str)}

Job Title: {job.get('title', '')}
Requirements: {', '.join(str(r) for r in raw_job_reqs) if raw_job_reqs else 'None specified'}
Description: {job.get('description', '')}

Return a valid JSON object with:
"matchScore": number between 0 and 100,
"summary": "1 sentence executive summary of match quality",
"reasons": ["Point 1 explaining match/gap", "Point 2 explaining experience alignment", "Point 3 recommendation"]"""

    try:
        llm_response = call_llm(prompt)
        if llm_response:
            parsed = json.loads(_strip_code_fences(llm_response))
            raw_score = parsed.get("matchScore")
            try:
                num_score = float(raw_score)
                score = max(0, min(100, num_score)) if math.isfinite(num_score) else calculated_score
                if score == int(score):
                    score = int(score)
            except (TypeError, ValueError):
                score = calculated_score

            reasons = parsed.get("reasons")
            if not isinstance(reasons, list):
                reasons = [
                    f"Matched skills: {', '.join(matched_skills) if matched_skills else 'General domain experience'}",
                    f"Candidate brings {len(candidate_skills)} total key skills.",
                ]

            return {
                "matchScore": score,
                "summary": parsed.get("summary")
                or f"Strong skills alignment in {', '.join(matched_skills) if matched_skills else 'core requirements'}.",
                "reasons": reasons,
                "matchedSkills": matched_skills,
                "missingSkills": missing_skills,
            }
    except Exception as exc:  # noqa: BLE001
        logger.warning("Matcher LLM fallback: %s", exc)

    return {
        "matchScore": calculated_score,
        "summary": f"Candidate matches {len(matched_skills)} out of {len(job_reqs) or 1} explicit skill requirements.",
        "reasons": [
            f"Directly matches: {', '.join(matched_skills)}"
            if matched_skills
            else "Limited direct keyword overlap.",
            f"Candidate profile contains {len(candidate_skills)} verified technical skills.",
            f"Evaluated for target role: {job.get('title', '')}.",
        ],
        "matchedSkills": matched_skills,
        "missingSkills": missing_skills,
    }
