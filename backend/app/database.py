"""MongoDB connection manager and BSON/JSON serialization helpers."""

import logging
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

from bson import ObjectId
from pymongo import ASCENDING, MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import get_mongo_uri

logger = logging.getLogger(__name__)

_client: Optional[MongoClient] = None
_db: Optional[Database] = None
_connected: bool = False
_lock = threading.Lock()


def _extract_db_name(uri: str) -> str:
    parsed = urlparse(uri)
    path = (parsed.path or "").lstrip("/")
    if path:
        return path.split("?")[0]
    return "hr_recruitment"


def connect_db() -> bool:
    """Connect to MongoDB preserving existing database/collections.

    Logs a warning and allows standalone fallback when MongoDB is unavailable.
    """
    global _client, _db, _connected
    with _lock:
        if _connected and _client is not None and _db is not None:
            return True
        uri = get_mongo_uri()
        try:
            client = MongoClient(uri, serverSelectionTimeoutMS=3000)
            client.admin.command("ping")
            db_name = _extract_db_name(uri)
            db = client[db_name]
            _ensure_indexes(db)
            _client = client
            _db = db
            _connected = True
            logger.info("MongoDB Connected: %s (db=%s)", db_name, db_name)
            return True
        except Exception as exc:  # noqa: BLE001
            _client = None
            _db = None
            _connected = False
            logger.warning(
                "MongoDB Connection Warning: %s. Running in standalone mode.",
                exc,
            )
            return False


def _ensure_indexes(db: Database) -> None:
    try:
        db.users.create_index([("email", ASCENDING)], unique=True)
    except PyMongoError as exc:
        logger.warning("Index creation warning: %s", exc)


def close_db() -> None:
    global _client, _db, _connected
    with _lock:
        if _client is not None:
            _client.close()
        _client = None
        _db = None
        _connected = False


def is_db_connected() -> bool:
    return _connected and _db is not None


def get_db() -> Optional[Database]:
    if is_db_connected():
        return _db
    return None


def get_collections() -> Tuple[Any, Any, Any, Any]:
    """Return (users, jobs, candidates, interviews) collections."""
    db = get_db()
    if db is None:
        raise RuntimeError("MongoDB is not connected.")
    return db.users, db.jobs, db.candidates, db.interviews


def is_valid_object_id(value: Any) -> bool:
    if isinstance(value, ObjectId):
        return True
    if not isinstance(value, str):
        return False
    return ObjectId.is_valid(value)


def to_object_id(value: Any) -> Optional[ObjectId]:
    if isinstance(value, ObjectId):
        return value
    if isinstance(value, str) and ObjectId.is_valid(value):
        return ObjectId(value)
    return None


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def format_iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def serialize_doc(value: Any) -> Any:
    """Recursively convert MongoDB ObjectIds and datetimes to JSON-safe values."""
    if value is None:
        return None
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        return format_iso(value)
    if isinstance(value, bytes):
        return None
    if isinstance(value, dict):
        result: Dict[str, Any] = {}
        for k, v in value.items():
            if k == "password":
                continue
            if k == "resumeFile" and isinstance(v, dict):
                result[k] = {"contentType": v.get("contentType", "")}
                continue
            result[k] = serialize_doc(v)
        return result
    if isinstance(value, list):
        return [serialize_doc(item) for item in value]
    return value


def populate_interview(doc: Optional[Dict[str, Any]], db: Database) -> Optional[Dict[str, Any]]:
    """Populate candidateId and jobId fields on an interview doc matching Mongoose populate."""
    if not doc:
        return None
    record = dict(doc)
    cand_id = record.get("candidateId")
    if cand_id and not isinstance(cand_id, dict):
        oid = to_object_id(cand_id)
        if oid:
            cand = db.candidates.find_one(
                {"_id": oid},
                {"name": 1, "email": 1, "skills": 1, "status": 1},
            )
            record["candidateId"] = cand if cand else str(cand_id)
    job_id = record.get("jobId")
    if job_id and not isinstance(job_id, dict):
        oid = to_object_id(job_id)
        if oid:
            job = db.jobs.find_one({"_id": oid}, {"title": 1})
            record["jobId"] = job if job else str(job_id)
    return serialize_doc(record)


def populate_candidate_applied_job(doc: Dict[str, Any], jobs_by_id: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    record = dict(doc)
    job_id = record.get("appliedJob")
    if job_id is not None:
        key = str(job_id)
        if key in jobs_by_id:
            record["appliedJob"] = {"_id": key, "title": jobs_by_id[key].get("title", "")}
    return serialize_doc(record)


def parse_iso_datetime(value: Any) -> Optional[datetime]:
    """Parse ISO-8601 date/time strings from JS frontend into timezone-aware UTC datetime."""
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_id_str(item: Any) -> str:
    if isinstance(item, dict):
        return str(item.get("_id") or item.get("id") or "")
    return str(item or "")
