"""Tailored interview question generation via LLM with standard fallback."""

import logging
from typing import Any, Dict, List, Union

from app.services.llm_client import call_llm

logger = logging.getLogger(__name__)

FALLBACK_QUESTIONS: List[str] = [
    "Tell us about your most challenging software development project.",
    "How do you ensure code quality and handle code reviews?",
    "Describe your experience with the technology stack required for this role.",
    "How do you handle tight deadlines or shifting requirements?",
    "Where do you see your technical leadership skills evolving?",
]


def generate_interview_questions(
    candidate_data: Dict[str, Any],
    job_details: Dict[str, Any],
) -> Union[str, List[str]]:
    name = candidate_data.get("name", "Candidate")
    title = job_details.get("title", "Software Role")
    skills = candidate_data.get("skills") or []
    prompt = (
        f"Generate 5 technical and behavioral interview questions for candidate {name} "
        f"applying for position {title}. Candidate skills: {', '.join(str(s) for s in skills)}."
    )
    try:
        response = call_llm(prompt)
        if response:
            return response
    except Exception as exc:  # noqa: BLE001
        logger.warning("LLM question generation fallback: %s", exc)
    return list(FALLBACK_QUESTIONS)
