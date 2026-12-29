"""Email/password authentication routes: signup, login, me, change-password."""

import logging
import re
import time
from typing import Any, Dict

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pymongo.errors import DuplicateKeyError

from app import store
from app.auth_utils import hash_password, require_auth, sign_token, verify_password
from app.database import get_db, is_db_connected, to_object_id, utc_now

logger = logging.getLogger(__name__)
router = APIRouter()

EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _normalize_email(email: Any) -> str:
    return str(email or "").strip().lower()


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"success": False, "message": message})


async def _read_json(request: Request) -> Dict[str, Any]:
    try:
        body = await request.json()
        return body if isinstance(body, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


@router.post("/signup")
async def signup(request: Request):
    try:
        body = await _read_json(request)
        name = str(body.get("name") or "").strip()
        email = _normalize_email(body.get("email"))
        password = str(body.get("password") or "")

        if not name or not email or not password:
            return _error(400, "Name, email, and password are required.")
        if not EMAIL_PATTERN.match(email):
            return _error(400, "Please enter a valid email address.")
        if len(password) < 8:
            return _error(400, "Password must be at least 8 characters.")

        hashed = hash_password(password)
        user_doc = {
            "name": name,
            "email": email,
            "password": hashed,
            "authProvider": "local",
            "createdAt": utc_now(),
        }

        if is_db_connected():
            db = get_db()
            if db.users.find_one({"email": email}):
                return _error(400, "Email already registered.")
            result = db.users.insert_one(user_doc)
            user_doc["_id"] = result.inserted_id
        else:
            if any(u.get("email") == email for u in store.users):
                return _error(400, "Email already registered.")
            user_doc["_id"] = f"user_{int(time.time() * 1000)}_{len(store.users)}"
            store.users.append(user_doc)

        token = sign_token(user_doc)
        return JSONResponse(
            status_code=201,
            content={"token": token, "user": {"name": user_doc["name"], "email": user_doc["email"]}},
        )
    except DuplicateKeyError:
        return _error(400, "Email already registered.")
    except Exception as exc:  # noqa: BLE001
        logger.error("Signup failed: %s", exc)
        return _error(500, "Unable to create your account. Please try again.")


@router.post("/login")
async def login(request: Request):
    try:
        body = await _read_json(request)
        email = _normalize_email(body.get("email"))
        password = str(body.get("password") or "")

        if not email or not password:
            return _error(400, "Email and password are required.")
        if not EMAIL_PATTERN.match(email):
            return _error(400, "Please enter a valid email address.")

        if is_db_connected():
            user = get_db().users.find_one({"email": email})
        else:
            user = next((u for u in store.users if u.get("email") == email), None)

        if not user or not verify_password(password, user.get("password") or ""):
            return _error(401, "Invalid email or password.")

        token = sign_token(user)
        return {
            "token": token,
            "user": {"name": user.get("name"), "email": user.get("email")},
        }
    except Exception as exc:  # noqa: BLE001
        logger.error("Login failed: %s", exc)
        return _error(500, "Unable to log in. Please try again.")


@router.get("/me")
async def me(current_user: Dict[str, Any] = Depends(require_auth)):
    email = current_user.get("email")
    user_id = current_user.get("userId")
    if not email:
        return _error(401, "Invalid authentication token.")

    user = None
    if is_db_connected():
        oid = to_object_id(user_id)
        if oid:
            user = get_db().users.find_one({"_id": oid}, {"name": 1, "email": 1, "authProvider": 1})
    else:
        user = next((u for u in store.users if str(u.get("_id")) == str(user_id)), None)

    if user:
        return {
            "success": True,
            "user": {"name": user.get("name"), "email": user.get("email"), "authProvider": "local"},
        }
    return {"success": True, "user": {"name": email.split("@")[0], "email": email}}


@router.put("/change-password")
async def change_password(request: Request, current_user: Dict[str, Any] = Depends(require_auth)):
    try:
        body = await _read_json(request)
        current_password = str(body.get("currentPassword") or "")
        new_password = str(body.get("newPassword") or "")

        if not current_password or not new_password:
            return _error(400, "Current password and new password are required.")
        if len(new_password) < 8:
            return _error(400, "Password must be at least 8 characters.")

        user_id = current_user.get("userId")
        if is_db_connected():
            oid = to_object_id(user_id)
            db = get_db()
            user = db.users.find_one({"_id": oid}) if oid else None
            if not user:
                return _error(404, "User account not found.")
            if not verify_password(current_password, user.get("password") or ""):
                return _error(401, "Current password is incorrect.")
            db.users.update_one({"_id": oid}, {"$set": {"password": hash_password(new_password)}})
        else:
            user = next((u for u in store.users if str(u.get("_id")) == str(user_id)), None)
            if not user:
                return _error(404, "User account not found.")
            if not verify_password(current_password, user.get("password") or ""):
                return _error(401, "Current password is incorrect.")
            user["password"] = hash_password(new_password)

        return {"message": "Password changed successfully."}
    except Exception as exc:  # noqa: BLE001
        logger.error("Password change failed: %s", exc)
        return _error(500, "Unable to change password. Please try again.")
