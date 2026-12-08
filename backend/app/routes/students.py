"""Admin student management routes."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..dependencies import require_admin
from ..evaluation import build_result_out
from ..models import Exam, ExamQuestion, Result, Submission, User
from ..schemas import StudentDetailOut, StudentSummaryOut

router = APIRouter(tags=["Students"])


@router.get("/admin/students", response_model=List[StudentSummaryOut])
def list_students(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """List all registered students along with attempt counts and average percentage."""
    students = (
        db.query(User)
        .filter(User.role == "student")
        .order_by(User.created_at.desc())
        .all()
    )

    stats_rows = (
        db.query(
            Submission.student_id,
            func.count(Result.id),
            func.avg(Result.percentage),
        )
        .join(Result, Result.submission_id == Submission.id)
        .filter(Submission.attempt_status == "submitted")
        .group_by(Submission.student_id)
        .all()
    )
    stats_map = {
        user_id: (count, round(float(avg_pct), 2) if avg_pct is not None else None)
        for user_id, count, avg_pct in stats_rows
    }

    summaries = []
    for s in students:
        count, avg_pct = stats_map.get(s.id, (0, None))
        summaries.append(
            StudentSummaryOut(
                id=s.id,
                name=s.name,
                student_id=s.student_id or "",
                email=s.email,
                created_at=s.created_at,
                exams_attempted=count,
                average_percentage=avg_pct,
            )
        )
    return summaries


@router.get("/admin/students/{student_id}", response_model=StudentDetailOut)
def get_student_detail(
    student_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Retrieve a student's profile and complete examination history by user ID or Student ID."""
    query = db.query(User).filter(User.role == "student")
    if student_id.isdigit():
        student = query.filter(
            (User.id == int(student_id))
            | (func.lower(User.student_id) == student_id.lower())
        ).first()
    else:
        student = query.filter(
            func.lower(User.student_id) == student_id.lower()
        ).first()

    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student not found.",
        )

    submissions = (
        db.query(Submission)
        .join(Result, Result.submission_id == Submission.id)
        .options(
            selectinload(Submission.student),
            selectinload(Submission.exam)
            .selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question),
            selectinload(Submission.result),
        )
        .filter(
            Submission.student_id == student.id,
            Submission.attempt_status == "submitted",
        )
        .order_by(Submission.submission_time.desc())
        .all()
    )

    results = [build_result_out(sub) for sub in submissions]
    avg_pct = (
        round(sum(r.percentage for r in results) / len(results), 2)
        if results
        else None
    )

    return StudentDetailOut(
        id=student.id,
        name=student.name,
        student_id=student.student_id or "",
        email=student.email,
        created_at=student.created_at,
        exams_attempted=len(results),
        average_percentage=avg_pct,
        results=results,
    )
