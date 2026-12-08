"""Automatic examination evaluation and shared response builders."""

import json
from typing import Dict, List, Optional
from sqlalchemy.orm import Session

from .models import Exam, Result, Submission, utcnow
from .schemas import (
    DetailedResultOut,
    ExamSummaryOut,
    QuestionAdminOut,
    QuestionEvaluationDetail,
    QuestionStudentOut,
    ResultOut,
)

VALID_OPTIONS = {"A", "B", "C", "D"}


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
                opt = v.strip().upper()
                if opt in VALID_OPTIONS:
                    cleaned[str(k)] = opt
        return cleaned
    except (ValueError, TypeError):
        return {}


def normalize_submitted_answers(raw_answers: Dict[str, Optional[str]]) -> Dict[str, str]:
    """Normalize incoming answer map to valid A/B/C/D selections."""
    cleaned: Dict[str, str] = {}
    for q_id, opt in raw_answers.items():
        if isinstance(opt, str):
            norm = opt.strip().upper()
            if norm in VALID_OPTIONS:
                cleaned[str(q_id)] = norm
    return cleaned


def evaluate_and_finalize_submission(
    db: Session,
    submission: Submission,
    answers: Dict[str, Optional[str]],
) -> Result:
    """Evaluate a student's submission against correct answers and persist Result."""
    exam: Exam = submission.exam
    cleaned_answers = normalize_submitted_answers(answers)

    questions = [eq.question for eq in exam.exam_questions]
    total_marks = round(sum(q.marks for q in questions), 2)

    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0
    raw_score = 0.0

    for q in questions:
        selected = cleaned_answers.get(str(q.id))
        if selected is None:
            unanswered_count += 1
        elif selected == q.correct_answer:
            correct_count += 1
            raw_score += q.marks
        else:
            incorrect_count += 1
            if exam.negative_marking_enabled:
                raw_score -= exam.negative_marking_deduction

    marks_obtained = round(min(raw_score, total_marks), 2)
    percentage = round((marks_obtained / total_marks) * 100, 2) if total_marks > 0 else 0.0
    pass_fail_status = "Pass" if percentage >= exam.passing_percentage else "Fail"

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
        evaluated_at=now,
    )
    db.add(result)
    db.commit()
    db.refresh(submission)
    db.refresh(result)
    return result


def build_question_admin_out(question) -> QuestionAdminOut:
    """Convert Question ORM object to admin schema with exam IDs."""
    return QuestionAdminOut(
        id=question.id,
        question_text=question.question_text,
        option_a=question.option_a,
        option_b=question.option_b,
        option_c=question.option_c,
        option_d=question.option_d,
        correct_answer=question.correct_answer,
        marks=question.marks,
        exam_ids=[link.exam_id for link in question.exam_links],
        created_at=question.created_at,
    )


def build_question_student_out(question) -> QuestionStudentOut:
    """Convert Question ORM object to student-safe schema without correct_answer."""
    return QuestionStudentOut(
        id=question.id,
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
    total_questions = res.correct_answers + res.incorrect_answers + res.unanswered_questions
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
    breakdown: List[QuestionEvaluationDetail] = []

    for eq in exam.exam_questions:
        q = eq.question
        selected = answers.get(str(q.id))
        if selected is None:
            outcome = "unanswered"
            awarded = 0.0
        elif selected == q.correct_answer:
            outcome = "correct"
            awarded = q.marks
        else:
            outcome = "incorrect"
            awarded = (
                -exam.negative_marking_deduction
                if exam.negative_marking_enabled
                else 0.0
            )
        breakdown.append(
            QuestionEvaluationDetail(
                question_id=q.id,
                question_text=q.question_text,
                option_a=q.option_a,
                option_b=q.option_b,
                option_c=q.option_c,
                option_d=q.option_d,
                marks=q.marks,
                selected_answer=selected,
                correct_answer=q.correct_answer if include_correct_answer else None,
                outcome=outcome,
                marks_awarded=round(awarded, 2),
            )
        )

    return DetailedResultOut(**base.model_dump(), question_breakdown=breakdown)
