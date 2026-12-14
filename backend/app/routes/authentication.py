"""Authentication routes for Admin and Student portals."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..auth import create_access_token, hash_password, verify_password
from ..database import get_db
from ..dependencies import get_current_user
from ..models import User
from ..schemas import (
    AdminLoginRequest,
    AdminRegisterRequest,
    StudentLoginRequest,
    StudentRegisterRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/admin/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
)
def admin_register(payload: AdminRegisterRequest, db: Session = Depends(get_db)):
    """Create a new administrator account with unique username and email."""
    normalized_username = payload.username.strip()
    normalized_email = payload.email.strip().lower()

    existing_username = (
        db.query(User)
        .filter(func.lower(User.username) == normalized_username.lower())
        .first()
    )
    if existing_username is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this username already exists.",
        )

    existing_email = (
        db.query(User)
        .filter(func.lower(User.email) == normalized_email)
        .first()
    )
    if existing_email is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    admin = User(
        name=payload.name.strip(),
        username=normalized_username,
        student_id=None,
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role="admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return UserOut.model_validate(admin)


@router.post("/admin/login", response_model=TokenResponse)
def admin_login(payload: AdminLoginRequest, db: Session = Depends(get_db)):
    """Authenticate an administrator using username or email and password."""
    identifier = payload.username.strip()
    admin = (
        db.query(User)
        .filter(
            User.role == "admin",
            (func.lower(User.username) == identifier.lower())
            | (func.lower(User.email) == identifier.lower()),
        )
        .first()
    )
    if admin is None or not verify_password(payload.password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid administrator username or password.",
        )

    token = create_access_token({"sub": str(admin.id), "role": "admin"})
    return TokenResponse(access_token=token, user=UserOut.model_validate(admin))


@router.post(
    "/student/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
)
def student_register(payload: StudentRegisterRequest, db: Session = Depends(get_db)):
    """Register a new student account with unique Student ID and email."""
    normalized_email = payload.email.strip().lower()
    normalized_student_id = payload.student_id.strip()

    existing_student_id = (
        db.query(User)
        .filter(func.lower(User.student_id) == normalized_student_id.lower())
        .first()
    )
    if existing_student_id is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A student with this Student ID is already registered.",
        )

    existing_email = (
        db.query(User)
        .filter(func.lower(User.email) == normalized_email)
        .first()
    )
    if existing_email is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    student = User(
        name=payload.name.strip(),
        username=None,
        student_id=normalized_student_id,
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role="student",
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    return UserOut.model_validate(student)


@router.post("/student/login", response_model=TokenResponse)
def student_login(payload: StudentLoginRequest, db: Session = Depends(get_db)):
    """Authenticate a student using email address or Student ID and password."""
    identifier = payload.identifier.strip()
    student = (
        db.query(User)
        .filter(
            User.role == "student",
            (func.lower(User.email) == identifier.lower())
            | (func.lower(User.student_id) == identifier.lower()),
        )
        .first()
    )
    if student is None or not verify_password(payload.password, student.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid student credentials.",
        )

    token = create_access_token({"sub": str(student.id), "role": "student"})
    return TokenResponse(access_token=token, user=UserOut.model_validate(student))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    """Return the authenticated user's profile."""
    return UserOut.model_validate(current_user)
