"""Examination attempt start, progress saving, and final submission routes."""

import json
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..dependencies import require_student
from ..evaluation import (
    build_detailed_result_out,
    build_exam_summary,
    build_question_student_out,
    evaluate_and_finalize_submission,
    normalize_submitted_answers,
    parse_answers,
)
from ..models import Exam, ExamQuestion, Submission, User, utcnow
from ..schemas import (
    DetailedResultOut,
    ProgressSaveRequest,
    StartExamResponse,
    SubmitExamRequest,
)

router = APIRouter(tags=["Submissions"])


def _load_published_exam(db: Session, exam_id: int) -> Exam:
    exam = (
        db.query(Exam)
        .options(selectinload(Exam.exam_questions).selectinload(ExamQuestion.question))
        .filter(Exam.id == exam_id, Exam.is_published.is_(True))
        .first()
    )
    if exam is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published examination not found.",
        )
    if len(exam.exam_questions) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This examination has no questions configured.",
        )
    return exam


@router.post("/exams/{exam_id}/start", response_model=StartExamResponse)
def start_exam(
    exam_id: int,
    db: Session = Depends(get_db),
    student: User = Depends(require_student),
):
    """Start or resume an examination attempt for the authenticated student."""
    exam = _load_published_exam(db, exam_id)

    submission = (
        db.query(Submission)
        .filter(
            Submission.student_id == student.id,
            Submission.exam_id == exam.id,
        )
        .first()
    )

    total_seconds = exam.duration_minutes * 60

    if submission is not None:
        if submission.attempt_status == "submitted":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You have already submitted this examination.",
            )

        elapsed = (utcnow() - submission.start_time).total_seconds()
        remaining = int(max(0, total_seconds - elapsed))
        if remaining <= 0:
            saved = parse_answers(submission.submitted_answers)
            evaluate_and_finalize_submission(db, submission, saved)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Examination time has expired and your saved answers were automatically submitted.",
            )

        return StartExamResponse(
            submission_id=submission.id,
            exam=build_exam_summary(exam, student_submission=submission),
            questions=[
                build_question_student_out(eq.question) for eq in exam.exam_questions
            ],
            start_time=submission.start_time,
            remaining_seconds=remaining,
            saved_answers=parse_answers(submission.submitted_answers),
        )

    submission = Submission(
        student_id=student.id,
        exam_id=exam.id,
        submitted_answers="{}",
        start_time=utcnow(),
        attempt_status="in_progress",
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    return StartExamResponse(
        submission_id=submission.id,
        exam=build_exam_summary(exam, student_submission=submission),
        questions=[
            build_question_student_out(eq.question) for eq in exam.exam_questions
        ],
        start_time=submission.start_time,
        remaining_seconds=total_seconds,
        saved_answers={},
    )


@router.put("/exams/{exam_id}/progress", status_code=status.HTTP_200_OK)
def save_progress(
    exam_id: int,
    payload: ProgressSaveRequest,
    db: Session = Depends(get_db),
    student: User = Depends(require_student),
):
    """Persist in-progress selected/typed answers on the backend before final submission."""
    submission = (
        db.query(Submission)
        .options(
            selectinload(Submission.exam)
            .selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question)
        )
        .filter(
            Submission.student_id == student.id,
            Submission.exam_id == exam_id,
        )
        .first()
    )
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active examination attempt not found.",
        )
    if submission.attempt_status == "submitted":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot modify answers after final submission.",
        )

    q_type_map = {
        str(eq.question.id): eq.question.question_type
        for eq in submission.exam.exam_questions
    }
    cleaned = normalize_submitted_answers(payload.answers, q_type_map)
    submission.submitted_answers = json.dumps(cleaned)
    db.commit()
    return {"message": "Progress saved.", "answered_count": len(cleaned)}


@router.post("/exams/{exam_id}/submit", response_model=DetailedResultOut)
def submit_exam(
    exam_id: int,
    payload: SubmitExamRequest,
    db: Session = Depends(get_db),
    student: User = Depends(require_student),
):
    """Submit final examination answers and trigger automatic evaluation."""
    submission = (
        db.query(Submission)
        .options(
            selectinload(Submission.exam)
            .selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question),
            selectinload(Submission.student),
        )
        .filter(
            Submission.student_id == student.id,
            Submission.exam_id == exam_id,
        )
        .first()
    )
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please start the examination before submitting.",
        )
    if submission.attempt_status == "submitted":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplicate submission blocked: examination already submitted.",
        )

    evaluate_and_finalize_submission(db, submission, payload.answers)
    return build_detailed_result_out(submission, include_correct_answer=False)
