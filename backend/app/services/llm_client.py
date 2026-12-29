"""Minimal Groq LLM client for resume parsing, matching, Q&A, and interview questions."""

import logging
from typing import Optional

import httpx

from app.config import get_groq_api_key, get_groq_model

logger = logging.getLogger(__name__)

GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions"


def call_llm(prompt: str, system_instruction: str = "") -> Optional[str]:
    """Send a prompt to Groq and return text, or None if GROQ_API_KEY is unset."""
    api_key = get_groq_api_key()
    if not api_key or api_key == "your_groq_api_key_here":
        logger.warning("GROQ_API_KEY is not configured. Returning fallback structured data.")
        return None

    payload = {
        "model": get_groq_model(),
        "messages": [
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.2,
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    with httpx.Client(timeout=45.0) as client:
        response = client.post(GROQ_CHAT_COMPLETIONS_URL, json=payload, headers=headers)
        response.raise_for_status()
        data = response.json()

    choices = data.get("choices") or []
    text = choices[0].get("message", {}).get("content") if choices else None
    if not text:
        raise RuntimeError("No response content returned from Groq API.")
    return text
