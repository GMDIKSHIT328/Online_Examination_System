"""FastAPI application entrypoint, database initialization, and router registration."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from scalar_fastapi import get_scalar_api_reference

from .auth import initialize_default_admin
from .database import Base, SessionLocal, engine
from .routes import (
    authentication,
    exams,
    questions,
    results,
    students,
    submissions,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize SQLite tables and default admin credentials on startup."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        initialize_default_admin(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Online Examination Evaluation System API",
    description="REST API for managing examinations, questions, student attempts, and automated evaluation.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(authentication.router)
app.include_router(questions.router)
app.include_router(exams.router)
app.include_router(submissions.router)
app.include_router(results.router)
app.include_router(students.router)


@app.get("/", tags=["Health"])
def root():
    """Root endpoint returning API status and documentation links."""
    return {
        "service": "Online Examination Evaluation System",
        "status": "running",
        "docs": "/docs",
        "redoc": "/redoc",
        "scalar": "/scalar",
    }


@app.get("/scalar", include_in_schema=False)
def scalar_html():
    """Serve Scalar interactive API documentation UI."""
    return get_scalar_api_reference(
        openapi_url=app.openapi_url,
        title=f"{app.title} — Scalar API Reference",
        persist_auth=True,
    )


@app.get("/health", tags=["Health"])
def health_check():
    """Simple health check endpoint."""
    return {"status": "ok"}
