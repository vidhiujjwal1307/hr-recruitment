"""HireSight FastAPI Application entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.auth_utils import require_auth
from app.database import close_db, connect_db, format_iso, is_db_connected, utc_now
from app.routers import (
    auth,
    jobs,
    match,
    public_applications,
    questions,
    resume,
    schedule,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    connect_db()
    yield
    close_db()


app = FastAPI(
    title="HireSight API",
    description="AI-powered HR Recruitment platform backend migrated to FastAPI.",
    version="2.0.0",
    lifespan=lifespan,
    redirect_slashes=False,
)

# Mirror Express cors({ origin: true, credentials: true })
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Requested-With", "Accept"],
)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException):
    if exc.status_code == 404 and exc.detail == "Not Found":
        message = "API route not found."
    else:
        message = str(exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "message": message},
    )


@app.exception_handler(HTTPException)
async def fastapi_http_exception_handler(_request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "message": str(exc.detail)},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    first_msg = "Invalid request payload."
    errors = exc.errors()
    if errors:
        first_msg = errors[0].get("msg", first_msg)
    return JSONResponse(
        status_code=400,
        content={"success": False, "message": first_msg},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    logger.error("API request error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "message": str(exc) or "An unexpected server error occurred.",
        },
    )


# Primary routes
app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(public_applications.router, prefix="/api/public", tags=["Public Applications"])

auth_dep = [Depends(require_auth)]
app.include_router(resume.router, prefix="/api/resume", tags=["Resume & Candidates"], dependencies=auth_dep)
app.include_router(jobs.router, prefix="/api/jobs", tags=["Jobs"], dependencies=auth_dep)
app.include_router(match.router, prefix="/api/match", tags=["Match"], dependencies=auth_dep)
app.include_router(questions.router, prefix="/api/questions", tags=["Questions"], dependencies=auth_dep)
app.include_router(schedule.router, prefix="/api/schedule", tags=["Schedule"], dependencies=auth_dep)

# Express alias mounts for strict exact path compatibility
app.include_router(resume.router, prefix="/api/upload-resume", tags=["Aliases"], dependencies=auth_dep)
app.include_router(questions.router, prefix="/api/generate-questions", tags=["Aliases"], dependencies=auth_dep)
app.include_router(schedule.router, prefix="/api/schedule-interview", tags=["Aliases"], dependencies=auth_dep)
app.include_router(resume.router, prefix="/api/candidates", tags=["Aliases"], dependencies=auth_dep)
app.add_api_route(
    "/api/analytics",
    resume.handle_get_analytics,
    methods=["GET"],
    tags=["Aliases"],
    dependencies=auth_dep,
)
app.add_api_route(
    "/api/analytics/analytics",
    resume.handle_get_analytics,
    methods=["GET"],
    tags=["Aliases"],
    dependencies=auth_dep,
)


@app.get("/api/health", tags=["Health"])
async def health_check():
    return {
        "status": "ok",
        "database": "connected" if is_db_connected() else "fallback",
        "timestamp": format_iso(utc_now()),
    }
