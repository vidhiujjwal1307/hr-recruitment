"""PDF and DOCX resume text extraction and structured LLM parsing."""

import io
import json
import logging
import re
from typing import Any, Dict, List

from docx import Document
from pypdf import PdfReader

from app.services.llm_client import call_llm

logger = logging.getLogger(__name__)

KNOWN_SKILLS = [
    "JavaScript", "TypeScript", "Node.js", "React", "React.js", "Express", "Express.js",
    "Vue", "Vue.js", "Angular", "Python", "Java", "C++", "C#", "SQL", "MongoDB", "PostgreSQL",
    "MySQL", "Redis", "Docker", "Kubernetes", "AWS", "Azure", "GCP", "HTML", "CSS", "Sass",
    "Git", "GitHub", "REST API", "RESTful APIs", "GraphQL", "Tailwind", "TailwindCSS",
    "Machine Learning", "Deep Learning", "LLM", "ChromaDB", "Numpy", "Pandas", "PyTorch",
    "TensorFlow", "Agile", "Scrum", "CI/CD",
]

EMAIL_REGEX = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
PHONE_REGEX = re.compile(r"(?:\+?\d[\d\s().-]{7,}\d)")
SKILLS_SECTION_REGEX = re.compile(
    r"(?:skills|technical skills|core competencies|technologies)\s*[:\-\n]+([^\n\r]+(?:\n[^\n\r]+){0,3})",
    re.IGNORECASE,
)


def extract_fallback_skills(raw_text: str) -> List[str]:
    """Extract skills from raw text via keyword and skills-section matching."""
    if not raw_text:
        return []

    found: List[str] = []
    seen = set()

    for kw in KNOWN_SKILLS:
        pattern = re.compile(r"(?<!\w)" + re.escape(kw) + r"(?!\w)", re.IGNORECASE)
        if pattern.search(raw_text) and kw not in seen:
            seen.add(kw)
            found.append(kw)

    match = SKILLS_SECTION_REGEX.search(raw_text)
    if match and match.group(1):
        items = re.split(r"[,•|;/\n]+", match.group(1))
        for item in items:
            cleaned = item.strip()
            if 1 < len(cleaned) < 30 and cleaned not in seen:
                seen.add(cleaned)
                found.append(cleaned)

    return found


def _extract_pdf_text(file_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(file_bytes))
    pages = []
    for page in reader.pages:
        pages.append(page.extract_text() or "")
    return "\n".join(pages).strip()


def _extract_docx_text(file_bytes: bytes) -> str:
    doc = Document(io.BytesIO(file_bytes))
    paragraphs = [p.text for p in doc.paragraphs if p.text]
    for table in doc.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                paragraphs.append(row_text)
    return "\n".join(paragraphs).strip()


def _strip_code_fences(raw: str) -> str:
    cleaned = raw.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def parse_resume(
    file_bytes: bytes,
    mime_type: str = "application/pdf",
    filename: str = "",
) -> Dict[str, Any]:
    """Extract raw text from PDF/DOCX bytes and parse into structured candidate JSON."""
    is_docx = (
        mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        or filename.lower().endswith(".docx")
    )

    raw_text = ""
    if is_docx:
        try:
            raw_text = _extract_docx_text(file_bytes)
        except Exception as exc:  # noqa: BLE001
            logger.warning("[ResumeParser] DOCX text extraction failed: %s", exc)
    else:
        try:
            raw_text = _extract_pdf_text(file_bytes)
        except Exception as exc:  # noqa: BLE001
            logger.warning("[ResumeParser] PDF text extraction failed: %s", exc)

    parsed_candidate: Dict[str, Any] = {
        "name": "Unknown Candidate",
        "email": "candidate@example.com",
        "phone": "",
        "skills": [],
        "experience": [],
        "education": [],
        "rawText": raw_text,
    }

    email_match = EMAIL_REGEX.search(raw_text)
    if email_match:
        parsed_candidate["email"] = email_match.group(0)

    phone_match = PHONE_REGEX.search(raw_text)
    if phone_match:
        parsed_candidate["phone"] = phone_match.group(0).strip()

    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    if lines and len(lines[0]) < 50:
        parsed_candidate["name"] = lines[0]

    prompt = f"""Extract the following fields from this resume text and return ONLY valid JSON, no markdown formatting, no extra commentary:
{{
  "name": "string",
  "email": "string",
  "skills": ["individual skill names, split from any comma-separated or bullet-pointed list"],
  "experience": [
    {{ "company": "string", "role": "string", "duration": "string" }}
  ],
  "education": [
    {{ "institution": "string", "degree": "string", "year": "string" }}
  ]
}}

If a field cannot be found, return an empty array or empty string for it, never omit the key.

Resume text:
{raw_text}"""

    try:
        raw_llm_response = call_llm(prompt)
        if raw_llm_response:
            cleaned_json_str = _strip_code_fences(raw_llm_response)
            try:
                llm_result = json.loads(cleaned_json_str)
                skills = llm_result.get("skills")
                experience = llm_result.get("experience")
                education = llm_result.get("education")
                parsed_candidate = {
                    "name": llm_result.get("name") or parsed_candidate["name"],
                    "email": llm_result.get("email") or parsed_candidate["email"],
                    "phone": parsed_candidate["phone"],
                    "skills": (
                        skills if isinstance(skills, list) and len(skills) > 0
                        else extract_fallback_skills(raw_text)
                    ),
                    "experience": experience if isinstance(experience, list) else [],
                    "education": education if isinstance(education, list) else [],
                    "rawText": raw_text,
                }
            except json.JSONDecodeError as parse_error:
                logger.error("[ResumeParser] JSON parse failure: %s", parse_error)
                parsed_candidate["skills"] = extract_fallback_skills(raw_text)
        else:
            parsed_candidate["skills"] = extract_fallback_skills(raw_text)
    except Exception as exc:  # noqa: BLE001
        logger.error("[ResumeParser] LLM invocation error: %s", exc)
        parsed_candidate["skills"] = extract_fallback_skills(raw_text)

    if not parsed_candidate["skills"]:
        parsed_candidate["skills"] = extract_fallback_skills(raw_text)

    return parsed_candidate
