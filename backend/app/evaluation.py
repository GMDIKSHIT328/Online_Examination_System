"""Automatic and manual examination evaluation and shared response builders."""

import json
import re
from typing import Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from .models import Exam, Result, Submission, utcnow
from .schemas import (
    DetailedResultOut,
    ExamSummaryOut,
    ManualGradeItem,
    QuestionAdminOut,
    QuestionEvaluationDetail,
    QuestionStudentOut,
    ResultOut,
)

VALID_MCQ_OPTIONS = {"A", "B", "C", "D"}


def _normalize_phrase(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def parse_answers(raw_json: Optional[str]) -> Dict[str, str]:
    """Safely parse stored JSON answers dictionary."""
    if not raw_json:
        return {}
    try:
        parsed = json.loads(raw_json)
        if not isinstance(parsed, dict):
            return {}
        cleaned: Dict[str, str] = {}
        for k, v in parsed.items():
            if isinstance(v, str):
                trimmed = v.strip()
                if trimmed:
                    cleaned[str(k)] = trimmed
        return cleaned
    except (ValueError, TypeError):
        return {}


def parse_question_scores(raw_json: Optional[str]) -> Dict[str, dict]:
    """Safely parse stored per-question evaluation scores JSON."""
    if not raw_json:
        return {}
    try:
        parsed = json.loads(raw_json)
        return parsed if isinstance(parsed, dict) else {}
    except (ValueError, TypeError):
        return {}


def normalize_submitted_answers(
    raw_answers: Dict[str, Optional[str]],
    question_type_map: Optional[Dict[str, str]] = None,
) -> Dict[str, str]:
    """Normalize incoming answer map according to each question's type."""
    cleaned: Dict[str, str] = {}
    for q_id, val in raw_answers.items():
        if not isinstance(val, str):
            continue
        trimmed = val.strip()
        if not trimmed:
            continue
        q_key = str(q_id)
        q_type = question_type_map.get(q_key) if question_type_map else None
        if q_type == "mcq":
            upper = trimmed.upper()
            if upper in VALID_MCQ_OPTIONS:
                cleaned[q_key] = upper
        else:
            cleaned[q_key] = trimmed[:10000]
    return cleaned


def _recalculate_result_totals(
    exam: Exam,
    answers: Dict[str, str],
    score_map: Dict[str, dict],
) -> tuple[float, float, int, int, int, float, str, str]:
    """Aggregate marks, counts, percentage, pass/fail, and grading status."""
    questions = [eq.question for eq in exam.exam_questions]
    total_marks = round(sum(q.marks for q in questions), 2)

    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0
    raw_score = 0.0
    has_pending = False

    for q in questions:
        entry = score_map.get(str(q.id))
        if not entry:
            unanswered_count += 1
            continue

        outcome = entry.get("outcome", "unanswered")
        awarded = float(entry.get("marks_awarded", 0.0))
        raw_score += awarded

        if outcome == "pending_review":
            has_pending = True
        elif outcome == "unanswered":
            unanswered_count += 1
        elif outcome in ("correct", "partial"):
            correct_count += 1
        else:
            incorrect_count += 1

    marks_obtained = round(min(raw_score, total_marks), 2)
    percentage = (
        round((marks_obtained / total_marks) * 100, 2) if total_marks > 0 else 0.0
    )
    pass_fail_status = "Pass" if percentage >= exam.passing_percentage else "Fail"
    grading_status = "pending_review" if has_pending else "evaluated"
    return (
        total_marks,
        marks_obtained,
        correct_count,
        incorrect_count,
        unanswered_count,
        percentage,
        pass_fail_status,
        grading_status,
    )


def evaluate_and_finalize_submission(
    db: Session,
    submission: Submission,
    answers: Dict[str, Optional[str]],
) -> Result:
    """Evaluate a student's submission automatically and persist Result."""
    exam: Exam = submission.exam
    questions = [eq.question for eq in exam.exam_questions]
    q_type_map = {str(q.id): q.question_type for q in questions}
    cleaned_answers = normalize_submitted_answers(answers, q_type_map)

    score_map: Dict[str, dict] = {}
    for q in questions:
        raw_ans = cleaned_answers.get(str(q.id))

        if q.question_type == "mcq":
            selected = raw_ans.upper() if raw_ans else None
            if selected not in VALID_MCQ_OPTIONS:
                score_map[str(q.id)] = {
                    "outcome": "unanswered",
                    "marks_awarded": 0.0,
                    "feedback": None,
                }
            elif selected == q.correct_answer:
                score_map[str(q.id)] = {
                    "outcome": "correct",
                    "marks_awarded": round(q.marks, 2),
                    "feedback": None,
                }
            else:
                penalty = (
                    -exam.negative_marking_deduction
                    if exam.negative_marking_enabled
                    else 0.0
                )
                score_map[str(q.id)] = {
                    "outcome": "incorrect",
                    "marks_awarded": round(penalty, 2),
                    "feedback": None,
                }

        elif q.question_type == "short":
            if not raw_ans:
                score_map[str(q.id)] = {
                    "outcome": "unanswered",
                    "marks_awarded": 0.0,
                    "feedback": None,
                }
            elif q.expected_answer:
                accepted = [
                    _normalize_phrase(part)
                    for part in re.split(r"[,|\n]+", q.expected_answer)
                    if part.strip()
                ]
                if _normalize_phrase(raw_ans) in accepted:
                    score_map[str(q.id)] = {
                        "outcome": "correct",
                        "marks_awarded": round(q.marks, 2),
                        "feedback": "Matched expected answer.",
                    }
                else:
                    score_map[str(q.id)] = {
                        "outcome": "incorrect",
                        "marks_awarded": 0.0,
                        "feedback": None,
                    }
            else:
                score_map[str(q.id)] = {
                    "outcome": "pending_review",
                    "marks_awarded": 0.0,
                    "feedback": None,
                }

        else:  # long answer
            if not raw_ans:
                score_map[str(q.id)] = {
                    "outcome": "unanswered",
                    "marks_awarded": 0.0,
                    "feedback": None,
                }
            else:
                score_map[str(q.id)] = {
                    "outcome": "pending_review",
                    "marks_awarded": 0.0,
                    "feedback": None,
                }

    (
        total_marks,
        marks_obtained,
        correct_count,
        incorrect_count,
        unanswered_count,
        percentage,
        pass_fail_status,
        grading_status,
    ) = _recalculate_result_totals(exam, cleaned_answers, score_map)

    now = utcnow()
    submission.submitted_answers = json.dumps(cleaned_answers)
    submission.submission_time = now
    submission.attempt_status = "submitted"

    result = Result(
        submission_id=submission.id,
        total_marks=total_marks,
        marks_obtained=marks_obtained,
        correct_answers=correct_count,
        incorrect_answers=incorrect_count,
        unanswered_questions=unanswered_count,
        percentage=percentage,
        pass_fail_status=pass_fail_status,
        grading_status=grading_status,
        question_scores=json.dumps(score_map),
        evaluated_at=now,
    )
    db.add(result)
    db.commit()
    db.refresh(submission)
    db.refresh(result)
    return result


def apply_manual_grades(
    db: Session,
    submission: Submission,
    grades: List[ManualGradeItem],
) -> Result:
    """Apply administrator manual grades/feedback to questions and recalculate Result."""
    exam: Exam = submission.exam
    result: Result = submission.result
    questions_by_id = {eq.question.id: eq.question for eq in exam.exam_questions}
    answers = parse_answers(submission.submitted_answers)
    score_map = parse_question_scores(result.question_scores)

    for item in grades:
        q = questions_by_id.get(item.question_id)
        if q is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Question #{item.question_id} is not part of this examination.",
            )
        if item.marks_awarded < 0 or item.marks_awarded > q.marks:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Marks for Question #{q.id} must be between 0 and {q.marks}.",
            )

        has_answer = bool(answers.get(str(q.id)))
        if item.marks_awarded >= q.marks:
            outcome = "correct"
        elif item.marks_awarded > 0:
            outcome = "partial"
        elif has_answer:
            outcome = "incorrect"
        else:
            outcome = "unanswered"

        score_map[str(q.id)] = {
            "outcome": outcome,
            "marks_awarded": round(float(item.marks_awarded), 2),
            "feedback": item.feedback.strip() if item.feedback else None,
        }

    # Any remaining pending_review items that were graded above are updated; if all
    # subjective items were reviewed in this pass or earlier, recalculate totals.
    (
        total_marks,
        marks_obtained,
        correct_count,
        incorrect_count,
        unanswered_count,
        percentage,
        pass_fail_status,
        grading_status,
    ) = _recalculate_result_totals(exam, answers, score_map)

    result.total_marks = total_marks
    result.marks_obtained = marks_obtained
    result.correct_answers = correct_count
    result.incorrect_answers = incorrect_count
    result.unanswered_questions = unanswered_count
    result.percentage = percentage
    result.pass_fail_status = pass_fail_status
    result.grading_status = grading_status
    result.question_scores = json.dumps(score_map)
    result.evaluated_at = utcnow()

    db.commit()
    db.refresh(submission)
    db.refresh(result)
    return result


def build_question_admin_out(question) -> QuestionAdminOut:
    """Convert Question ORM object to admin schema with exam IDs."""
    return QuestionAdminOut(
        id=question.id,
        question_type=question.question_type,
        question_text=question.question_text,
        option_a=question.option_a,
        option_b=question.option_b,
        option_c=question.option_c,
        option_d=question.option_d,
        correct_answer=question.correct_answer,
        expected_answer=question.expected_answer,
        marks=question.marks,
        exam_ids=[link.exam_id for link in question.exam_links],
        created_at=question.created_at,
    )


def build_question_student_out(question) -> QuestionStudentOut:
    """Convert Question ORM object to student-safe schema without answer keys."""
    return QuestionStudentOut(
        id=question.id,
        question_type=question.question_type,
        question_text=question.question_text,
        option_a=question.option_a,
        option_b=question.option_b,
        option_c=question.option_c,
        option_d=question.option_d,
        marks=question.marks,
    )


def build_exam_summary(
    exam: Exam,
    attempt_count: Optional[int] = None,
    student_submission: Optional[Submission] = None,
) -> ExamSummaryOut:
    """Build ExamSummaryOut from an Exam ORM model."""
    questions = [eq.question for eq in exam.exam_questions]
    total_marks = round(sum(q.marks for q in questions), 2)
    return ExamSummaryOut(
        id=exam.id,
        exam_name=exam.exam_name,
        description=exam.description,
        duration_minutes=exam.duration_minutes,
        passing_percentage=exam.passing_percentage,
        negative_marking_enabled=exam.negative_marking_enabled,
        negative_marking_deduction=exam.negative_marking_deduction,
        is_published=exam.is_published,
        total_questions=len(questions),
        total_marks=total_marks,
        attempt_count=attempt_count,
        student_attempt_status=(
            student_submission.attempt_status if student_submission else None
        ),
        student_submission_id=(
            student_submission.id if student_submission else None
        ),
        created_at=exam.created_at,
    )


def build_result_out(submission: Submission) -> ResultOut:
    """Build ResultOut from a finalized Submission with its Result."""
    res = submission.result
    exam = submission.exam
    student = submission.student
    total_questions = len(exam.exam_questions)
    return ResultOut(
        result_id=res.id,
        submission_id=submission.id,
        exam_id=exam.id,
        exam_name=exam.exam_name,
        student_user_id=student.id,
        student_name=student.name,
        student_id=student.student_id or "",
        total_questions=total_questions,
        correct_answers=res.correct_answers,
        incorrect_answers=res.incorrect_answers,
        unanswered_questions=res.unanswered_questions,
        total_marks=res.total_marks,
        marks_obtained=res.marks_obtained,
        percentage=res.percentage,
        passing_percentage=exam.passing_percentage,
        pass_fail_status=res.pass_fail_status,
        grading_status=res.grading_status,
        negative_marking_enabled=exam.negative_marking_enabled,
        negative_marking_deduction=exam.negative_marking_deduction,
        start_time=submission.start_time,
        submission_time=submission.submission_time or res.evaluated_at,
    )


def build_detailed_result_out(
    submission: Submission, include_correct_answer: bool
) -> DetailedResultOut:
    """Build DetailedResultOut including per-question evaluation breakdown."""
    base = build_result_out(submission)
    exam = submission.exam
    answers = parse_answers(submission.submitted_answers)
    score_map = parse_question_scores(submission.result.question_scores)
    breakdown: List[QuestionEvaluationDetail] = []

    for eq in exam.exam_questions:
        q = eq.question
        selected = answers.get(str(q.id))
        entry = score_map.get(str(q.id))

        if entry:
            outcome = entry.get("outcome", "unanswered")
            awarded = float(entry.get("marks_awarded", 0.0))
            feedback = entry.get("feedback")
        else:
            if selected is None:
                outcome = "unanswered"
                awarded = 0.0
            elif q.question_type == "mcq" and selected == q.correct_answer:
                outcome = "correct"
                awarded = q.marks
            elif q.question_type == "mcq":
                outcome = "incorrect"
                awarded = (
                    -exam.negative_marking_deduction
                    if exam.negative_marking_enabled
                    else 0.0
                )
            else:
                outcome = "pending_review"
                awarded = 0.0
            feedback = None

        breakdown.append(
            QuestionEvaluationDetail(
                question_id=q.id,
                question_type=q.question_type,
                question_text=q.question_text,
                option_a=q.option_a,
                option_b=q.option_b,
                option_c=q.option_c,
                option_d=q.option_d,
                marks=q.marks,
                selected_answer=selected,
                correct_answer=(
                    q.correct_answer if include_correct_answer else None
                ),
                expected_answer=(
                    q.expected_answer if include_correct_answer else None
                ),
                outcome=outcome,
                marks_awarded=round(awarded, 2),
                feedback=feedback,
            )
        )

    return DetailedResultOut(**base.model_dump(), question_breakdown=breakdown)
