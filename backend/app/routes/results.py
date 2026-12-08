"""Result retrieval, manual grading, filtering, sorting, and CSV export routes."""

import csv
import io
from typing import List, Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..dependencies import require_admin, require_student
from ..evaluation import (
    apply_manual_grades,
    build_detailed_result_out,
    build_result_out,
)
from ..models import Exam, ExamQuestion, Result, Submission, User
from ..schemas import DetailedResultOut, ManualGradeRequest, ResultOut

router = APIRouter(tags=["Results"])


def _query_submitted_submissions(db: Session):
    return (
        db.query(Submission)
        .join(Result, Result.submission_id == Submission.id)
        .join(User, User.id == Submission.student_id)
        .join(Exam, Exam.id == Submission.exam_id)
        .options(
            selectinload(Submission.student),
            selectinload(Submission.exam)
            .selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question),
            selectinload(Submission.result),
        )
        .filter(Submission.attempt_status == "submitted")
    )


def _filter_and_sort_admin_results(
    db: Session,
    search: Optional[str],
    exam_id: Optional[int],
    grading_status: Optional[str],
    sort_by: str,
    sort_order: str,
) -> List[ResultOut]:
    query = _query_submitted_submissions(db)

    if exam_id is not None:
        query = query.filter(Submission.exam_id == exam_id)

    if grading_status in ("evaluated", "pending_review"):
        query = query.filter(Result.grading_status == grading_status)

    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        query = query.filter(
            (User.name.ilike(term)) | (User.student_id.ilike(term))
        )

    sort_column_map = {
        "marks": Result.marks_obtained,
        "percentage": Result.percentage,
        "submission_time": Submission.submission_time,
        "student_name": User.name,
    }
    col = sort_column_map.get(sort_by, Submission.submission_time)
    order_expr = col.asc() if sort_order == "asc" else col.desc()

    submissions = query.order_by(order_expr).all()
    return [build_result_out(sub) for sub in submissions]


@router.get("/student/results", response_model=List[ResultOut])
def list_student_results(
    db: Session = Depends(get_db),
    student: User = Depends(require_student),
):
    """Return all evaluated examination results for the logged-in student."""
    submissions = (
        _query_submitted_submissions(db)
        .filter(Submission.student_id == student.id)
        .order_by(Submission.submission_time.desc())
        .all()
    )
    return [build_result_out(sub) for sub in submissions]


@router.get("/student/results/{submission_id}", response_model=DetailedResultOut)
def get_student_result_detail(
    submission_id: int,
    db: Session = Depends(get_db),
    student: User = Depends(require_student),
):
    """Return a specific examination result only if it belongs to the current student."""
    submission = (
        _query_submitted_submissions(db)
        .filter(Submission.id == submission_id)
        .first()
    )
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Result not found.",
        )
    if submission.student_id != student.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view another student's result.",
        )
    return build_detailed_result_out(submission, include_correct_answer=False)


@router.get("/admin/results", response_model=List[ResultOut])
def list_admin_results(
    search: Optional[str] = Query(default=None),
    exam_id: Optional[int] = Query(default=None),
    grading_status: Optional[Literal["evaluated", "pending_review"]] = Query(
        default=None
    ),
    sort_by: Literal["marks", "percentage", "submission_time", "student_name"] = Query(
        default="submission_time"
    ),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """List all student examination results with search, filter, and sorting."""
    return _filter_and_sort_admin_results(
        db, search, exam_id, grading_status, sort_by, sort_order
    )


@router.get("/admin/results/export")
def export_admin_results_csv(
    search: Optional[str] = Query(default=None),
    exam_id: Optional[int] = Query(default=None),
    grading_status: Optional[Literal["evaluated", "pending_review"]] = Query(
        default=None
    ),
    sort_by: Literal["marks", "percentage", "submission_time", "student_name"] = Query(
        default="submission_time"
    ),
    sort_order: Literal["asc", "desc"] = Query(default="desc"),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Export filtered examination results as a downloadable CSV file."""
    results = _filter_and_sort_admin_results(
        db, search, exam_id, grading_status, sort_by, sort_order
    )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Student Name",
            "Student ID",
            "Examination Name",
            "Total Questions",
            "Correct Answers",
            "Incorrect Answers",
            "Unanswered Questions",
            "Maximum Marks",
            "Marks Obtained",
            "Percentage",
            "Status",
            "Grading Status",
            "Submission Date & Time",
        ]
    )
    for r in results:
        writer.writerow(
            [
                r.student_name,
                r.student_id,
                r.exam_name,
                r.total_questions,
                r.correct_answers,
                r.incorrect_answers,
                r.unanswered_questions,
                r.total_marks,
                r.marks_obtained,
                f"{r.percentage}%",
                r.pass_fail_status,
                r.grading_status,
                r.submission_time.strftime("%Y-%m-%d %H:%M:%S"),
            ]
        )

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="examination_results.csv"'
        },
    )


@router.get("/admin/results/{submission_id}", response_model=DetailedResultOut)
def get_admin_result_detail(
    submission_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Return full evaluated result breakdown for a submission (Admin only)."""
    submission = (
        _query_submitted_submissions(db)
        .filter(Submission.id == submission_id)
        .first()
    )
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Result not found.",
        )
    return build_detailed_result_out(submission, include_correct_answer=True)


@router.put("/admin/results/{submission_id}/grade", response_model=DetailedResultOut)
def grade_submission_manually(
    submission_id: int,
    payload: ManualGradeRequest,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Assign manual marks and feedback for subjective/short/long answers."""
    submission = (
        _query_submitted_submissions(db)
        .filter(Submission.id == submission_id)
        .first()
    )
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Submission not found.",
        )
    apply_manual_grades(db, submission, payload.grades)
    return build_detailed_result_out(submission, include_correct_answer=True)
