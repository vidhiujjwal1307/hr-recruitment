"""Empty in-memory fallback store used strictly when MongoDB is disconnected."""

from typing import Any, Dict, List

users: List[Dict[str, Any]] = []
candidates: List[Dict[str, Any]] = []
jobs: List[Dict[str, Any]] = []
interviews: List[Dict[str, Any]] = []
