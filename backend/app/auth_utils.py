"""JWT signing/verification, bcrypt password hashing, and FastAPI auth dependency."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict

import bcrypt
import jwt
from fastapi import HTTPException, Request

from app.config import get_jwt_secret

JWT_ALGORITHM = "HS256"
JWT_EXPIRY_DAYS = 7


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not plain_password or not hashed_password:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def sign_token(user: Dict[str, Any]) -> str:
    now = datetime.now(timezone.utc)
    user_id = str(user.get("_id") or user.get("id") or "")
    if not user_id:
        raise ValueError("User record is missing an account identifier.")
    payload = {
        "userId": user_id,
        "email": user.get("email", ""),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=JWT_EXPIRY_DAYS)).timestamp()),
    }
    token = jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)
    return token if isinstance(token, str) else token.decode("utf-8")


def decode_token(token: str) -> Dict[str, Any]:
    return jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])


async def require_auth(request: Request) -> Dict[str, Any]:
    authorization = request.headers.get("authorization") or ""
    parts = authorization.split(" ")
    if len(parts) != 2 or parts[0] != "Bearer" or not parts[1]:
        raise HTTPException(status_code=401, detail="Authentication required. Provide a Bearer token.")
    try:
        payload = decode_token(parts[1])
        request.state.user = payload
        return payload
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token.")
