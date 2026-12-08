"""Question management routes (Admin only)."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..dependencies import require_admin
from ..evaluation import build_question_admin_out
from ..models import Exam, ExamQuestion, Question, Submission, User
from ..schemas import QuestionAdminOut, QuestionCreate, QuestionType, QuestionUpdate

router = APIRouter(tags=["Questions"])


def _sync_question_exams(db: Session, question: Question, exam_ids: List[int]) -> None:
    """Assign or update the examinations linked to a question."""
    unique_exam_ids = list(dict.fromkeys(exam_ids))
    if unique_exam_ids:
        exams = db.query(Exam).filter(Exam.id.in_(unique_exam_ids)).all()
        if len(exams) != len(unique_exam_ids):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="One or more specified examinations were not found.",
            )

    current_exam_ids = {link.exam_id for link in question.exam_links}
    target_exam_ids = set(unique_exam_ids)
    changed_exam_ids = current_exam_ids.symmetric_difference(target_exam_ids)

    if changed_exam_ids:
        attempt_exists = (
            db.query(Submission)
            .filter(Submission.exam_id.in_(changed_exam_ids))
            .first()
        )
        if attempt_exists is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot reassign questions for an examination that already has student attempts.",
            )

    for link in list(question.exam_links):
        if link.exam_id not in target_exam_ids:
            db.delete(link)

    for exam_id in unique_exam_ids:
        if exam_id not in current_exam_ids:
            max_order = (
                db.query(ExamQuestion)
                .filter(ExamQuestion.exam_id == exam_id)
                .count()
            )
            db.add(
                ExamQuestion(
                    exam_id=exam_id,
                    question_id=question.id,
                    order_index=max_order,
                )
            )


@router.get("/questions", response_model=List[QuestionAdminOut])
def list_questions(
    question_type: Optional[QuestionType] = Query(default=None),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Return all questions in the question bank (Admin only)."""
    query = db.query(Question).options(selectinload(Question.exam_links))
    if question_type is not None:
        query = query.filter(Question.question_type == question_type)
    questions = query.order_by(Question.id.desc()).all()
    return [build_question_admin_out(q) for q in questions]


@router.post(
    "/admin/questions",
    response_model=QuestionAdminOut,
    status_code=status.HTTP_201_CREATED,
)
def create_question(
    payload: QuestionCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Create a new MCQ, short-answer, or long-answer question."""
    question = Question(
        question_type=payload.question_type,
        question_text=payload.question_text,
        option_a=payload.option_a,
        option_b=payload.option_b,
        option_c=payload.option_c,
        option_d=payload.option_d,
        correct_answer=payload.correct_answer,
        expected_answer=payload.expected_answer,
        marks=payload.marks,
    )
    db.add(question)
    db.flush()

    if payload.exam_ids:
        _sync_question_exams(db, question, payload.exam_ids)

    db.commit()
    db.refresh(question)
    return build_question_admin_out(question)


@router.put("/admin/questions/{question_id}", response_model=QuestionAdminOut)
def update_question(
    question_id: int,
    payload: QuestionUpdate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Update an existing question's type, content, answer key, marks, or exam links."""
    question = (
        db.query(Question)
        .options(selectinload(Question.exam_links))
        .filter(Question.id == question_id)
        .first()
    )
    if question is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Question not found.",
        )

    for field in (
        "question_type",
        "question_text",
        "option_a",
        "option_b",
        "option_c",
        "option_d",
        "correct_answer",
        "expected_answer",
        "marks",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(question, field, val.strip() if isinstance(val, str) else val)

    if question.question_type == "mcq":
        for opt_field in ("option_a", "option_b", "option_c", "option_d"):
            if not getattr(question, opt_field):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"{opt_field} is required for MCQ questions.",
                )
        if question.correct_answer not in {"A", "B", "C", "D"}:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="correct_answer (A, B, C, or D) is required for MCQ questions.",
            )
        question.expected_answer = None
    else:
        question.option_a = None
        question.option_b = None
        question.option_c = None
        question.option_d = None
        question.correct_answer = None
        if isinstance(question.expected_answer, str) and not question.expected_answer.strip():
            question.expected_answer = None

    if payload.exam_ids is not None:
        _sync_question_exams(db, question, payload.exam_ids)

    db.commit()
    db.refresh(question)
    return build_question_admin_out(question)


@router.delete("/admin/questions/{question_id}", status_code=status.HTTP_200_OK)
def delete_question(
    question_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Delete a question if it is not used in an exam with existing submissions."""
    question = (
        db.query(Question)
        .options(selectinload(Question.exam_links))
        .filter(Question.id == question_id)
        .first()
    )
    if question is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Question not found.",
        )

    linked_exam_ids = [link.exam_id for link in question.exam_links]
    if linked_exam_ids:
        has_attempts = (
            db.query(Submission)
            .filter(Submission.exam_id.in_(linked_exam_ids))
            .first()
        )
        if has_attempts is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete a question assigned to an examination with existing attempts.",
            )

    db.delete(question)
    db.commit()
    return {"message": "Question deleted successfully.", "question_id": question_id}
