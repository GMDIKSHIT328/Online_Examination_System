"""Examination management and Admin dashboard overview routes."""

from typing import List, Union
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..dependencies import get_current_user, require_admin
from ..evaluation import (
    build_exam_summary,
    build_question_admin_out,
    build_question_student_out,
)
from ..models import Exam, ExamQuestion, Question, Result, Submission, User
from ..schemas import (
    AdminDashboardOut,
    ExamAdminDetailOut,
    ExamCreate,
    ExamStudentDetailOut,
    ExamSummaryOut,
    ExamUpdate,
    RecentActivityItem,
)

router = APIRouter(tags=["Examinations"])


def _attach_exam_questions(db: Session, exam: Exam, question_ids: List[int]) -> None:
    """Validate and assign ordered questions to an examination."""
    unique_ids = list(dict.fromkeys(question_ids))
    if unique_ids:
        found = db.query(Question).filter(Question.id.in_(unique_ids)).all()
        if len(found) != len(unique_ids):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="One or more selected questions were not found.",
            )

    db.query(ExamQuestion).filter(ExamQuestion.exam_id == exam.id).delete()
    db.flush()

    for idx, q_id in enumerate(unique_ids):
        db.add(ExamQuestion(exam_id=exam.id, question_id=q_id, order_index=idx))


def _load_exam(db: Session, exam_id: int) -> Exam:
    exam = (
        db.query(Exam)
        .options(
            selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question)
            .selectinload(Question.exam_links)
        )
        .filter(Exam.id == exam_id)
        .first()
    )
    if exam is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Examination not found.",
        )
    return exam


@router.get("/admin/dashboard", response_model=AdminDashboardOut)
def get_admin_dashboard(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Return high-level system statistics and recent examination activity."""
    total_students = db.query(User).filter(User.role == "student").count()
    total_exams = db.query(Exam).count()
    published_exams = db.query(Exam).filter(Exam.is_published.is_(True)).count()
    total_questions = db.query(Question).count()
    total_attempts = (
        db.query(Submission)
        .filter(Submission.attempt_status == "submitted")
        .count()
    )

    recent_subs = (
        db.query(Submission)
        .join(Result, Result.submission_id == Submission.id)
        .options(
            selectinload(Submission.student),
            selectinload(Submission.exam),
            selectinload(Submission.result),
        )
        .filter(Submission.attempt_status == "submitted")
        .order_by(Submission.submission_time.desc())
        .limit(10)
        .all()
    )

    recent_activity = [
        RecentActivityItem(
            submission_id=sub.id,
            student_name=sub.student.name,
            student_id=sub.student.student_id or "",
            exam_name=sub.exam.exam_name,
            marks_obtained=sub.result.marks_obtained,
            total_marks=sub.result.total_marks,
            percentage=sub.result.percentage,
            pass_fail_status=sub.result.pass_fail_status,
            grading_status=sub.result.grading_status,
            submission_time=sub.submission_time or sub.result.evaluated_at,
        )
        for sub in recent_subs
    ]

    return AdminDashboardOut(
        total_students=total_students,
        total_exams=total_exams,
        published_exams=published_exams,
        total_questions=total_questions,
        total_attempts=total_attempts,
        recent_activity=recent_activity,
    )


@router.post(
    "/admin/exams",
    response_model=ExamAdminDetailOut,
    status_code=status.HTTP_201_CREATED,
)
def create_exam(
    payload: ExamCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Create a new examination and link selected questions."""
    if payload.is_published and len(payload.question_ids) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one question before publishing an examination.",
        )

    exam = Exam(
        exam_name=payload.exam_name,
        description=payload.description.strip(),
        duration_minutes=payload.duration_minutes,
        passing_percentage=payload.passing_percentage,
        negative_marking_enabled=payload.negative_marking_enabled,
        negative_marking_deduction=payload.negative_marking_deduction,
        is_published=payload.is_published,
    )
    db.add(exam)
    db.flush()

    _attach_exam_questions(db, exam, payload.question_ids)
    db.commit()

    loaded = _load_exam(db, exam.id)
    summary = build_exam_summary(loaded, attempt_count=0)
    questions = [build_question_admin_out(eq.question) for eq in loaded.exam_questions]
    return ExamAdminDetailOut(**summary.model_dump(), questions=questions)


@router.get("/exams", response_model=List[ExamSummaryOut])
def list_exams(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List examinations tailored to admin (all) or student (published only)."""
    query = db.query(Exam).options(
        selectinload(Exam.exam_questions).selectinload(ExamQuestion.question)
    )
    if current_user.role != "admin":
        query = query.filter(Exam.is_published.is_(True))

    exams = query.order_by(Exam.created_at.desc(), Exam.id.desc()).all()

    if current_user.role == "admin":
        attempt_rows = (
            db.query(Submission.exam_id, func.count(Submission.id))
            .group_by(Submission.exam_id)
            .all()
        )
        attempt_map = {exam_id: count for exam_id, count in attempt_rows}
        return [
            build_exam_summary(e, attempt_count=attempt_map.get(e.id, 0))
            for e in exams
        ]

    student_subs = (
        db.query(Submission)
        .filter(Submission.student_id == current_user.id)
        .all()
    )
    sub_map = {sub.exam_id: sub for sub in student_subs}
    return [
        build_exam_summary(e, student_submission=sub_map.get(e.id))
        for e in exams
    ]


@router.get(
    "/exams/{exam_id}",
    response_model=Union[ExamAdminDetailOut, ExamStudentDetailOut],
)
def get_exam_detail(
    exam_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return examination details; never expose correct answers to students."""
    exam = _load_exam(db, exam_id)

    if current_user.role == "admin":
        attempt_count = (
            db.query(Submission).filter(Submission.exam_id == exam.id).count()
        )
        summary = build_exam_summary(exam, attempt_count=attempt_count)
        questions = [
            build_question_admin_out(eq.question) for eq in exam.exam_questions
        ]
        return ExamAdminDetailOut(**summary.model_dump(), questions=questions)

    if not exam.is_published:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Examination not found or not currently published.",
        )

    student_sub = (
        db.query(Submission)
        .filter(
            Submission.exam_id == exam.id,
            Submission.student_id == current_user.id,
        )
        .first()
    )
    summary = build_exam_summary(exam, student_submission=student_sub)
    questions = [
        build_question_student_out(eq.question) for eq in exam.exam_questions
    ]
    return ExamStudentDetailOut(**summary.model_dump(), questions=questions)


@router.put("/admin/exams/{exam_id}", response_model=ExamAdminDetailOut)
def update_exam(
    exam_id: int,
    payload: ExamUpdate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Update examination settings, publication status, or assigned questions."""
    exam = _load_exam(db, exam_id)
    attempt_count = db.query(Submission).filter(Submission.exam_id == exam.id).count()

    if attempt_count > 0:
        if payload.question_ids is not None:
            current_ids = [eq.question_id for eq in exam.exam_questions]
            if list(dict.fromkeys(payload.question_ids)) != current_ids:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot change questions after students have attempted this examination.",
                )
        if (
            payload.negative_marking_enabled is not None
            and payload.negative_marking_enabled != exam.negative_marking_enabled
        ) or (
            payload.negative_marking_deduction is not None
            and payload.negative_marking_deduction != exam.negative_marking_deduction
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot modify negative marking rules after attempts exist.",
            )

    for field in (
        "exam_name",
        "description",
        "duration_minutes",
        "passing_percentage",
        "negative_marking_enabled",
        "negative_marking_deduction",
        "is_published",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(exam, field, val.strip() if isinstance(val, str) else val)

    if payload.question_ids is not None:
        _attach_exam_questions(db, exam, payload.question_ids)

    db.flush()
    final_question_count = (
        db.query(ExamQuestion).filter(ExamQuestion.exam_id == exam.id).count()
    )
    if exam.is_published and final_question_count == 0:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot publish an examination with zero questions.",
        )

    db.commit()
    loaded = _load_exam(db, exam.id)
    summary = build_exam_summary(loaded, attempt_count=attempt_count)
    questions = [build_question_admin_out(eq.question) for eq in loaded.exam_questions]
    return ExamAdminDetailOut(**summary.model_dump(), questions=questions)


@router.delete("/admin/exams/{exam_id}", status_code=status.HTTP_200_OK)
def delete_exam(
    exam_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Delete an examination only if no student attempts exist."""
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if exam is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Examination not found.",
        )

    attempt_count = db.query(Submission).filter(Submission.exam_id == exam.id).count()
    if attempt_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete an examination that already has student attempts.",
        )

    db.delete(exam)
    db.commit()
    return {"message": "Examination deleted successfully.", "exam_id": exam_id}
