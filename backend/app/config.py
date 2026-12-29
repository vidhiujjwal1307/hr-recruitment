"""Environment configuration for HireSight FastAPI backend."""

import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

DEFAULT_JWT_SECRET = "hr_recruitment_jwt_secret_2026_default_key"
DEFAULT_MONGO_URI = "mongodb://localhost:27017/hr_recruitment"


def get_port() -> int:
    try:
        return int(os.getenv("PORT", "8000").strip())
    except ValueError:
        return 8000


def get_mongo_uri() -> str:
    return os.getenv("MONGO_URI") or DEFAULT_MONGO_URI


def get_jwt_secret() -> str:
    return os.getenv("JWT_SECRET") or DEFAULT_JWT_SECRET


def get_groq_api_key() -> str:
    return (os.getenv("GROQ_API_KEY") or "").strip()


def get_groq_model() -> str:
    return (os.getenv("GROQ_MODEL") or "llama-3.3-70b-versatile").strip()
