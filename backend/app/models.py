"""SQLAlchemy ORM models for the Online Examination Evaluation System."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .database import Base


def utcnow() -> datetime:
    """Return current naive UTC datetime for SQLite compatibility."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    """Stores both administrator and student accounts."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    username = Column(String(80), unique=True, nullable=True, index=True)
    student_id = Column(String(60), unique=True, nullable=True, index=True)
    email = Column(String(160), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="student", index=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    submissions = relationship(
        "Submission", back_populates="student", cascade="all, delete-orphan"
    )


class Question(Base):
    """Question bank entry supporting MCQ, short-answer, and long-answer questions."""

    __tablename__ = "questions"

    id = Column(Integer, primary_key=True, index=True)
    question_type = Column(String(20), nullable=False, default="mcq", index=True)
    question_text = Column(Text, nullable=False)
    option_a = Column(String(500), nullable=True)
    option_b = Column(String(500), nullable=True)
    option_c = Column(String(500), nullable=True)
    option_d = Column(String(500), nullable=True)
    correct_answer = Column(String(1), nullable=True)  # A, B, C, or D for MCQ
    expected_answer = Column(Text, nullable=True)  # Keywords/model answer for short/long
    marks = Column(Float, nullable=False, default=1.0)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    exam_links = relationship(
        "ExamQuestion", back_populates="question", cascade="all, delete-orphan"
    )


class Exam(Base):
    """Examination configuration and publication state."""

    __tablename__ = "exams"

    id = Column(Integer, primary_key=True, index=True)
    exam_name = Column(String(200), nullable=False)
    description = Column(Text, nullable=False, default="")
    duration_minutes = Column(Integer, nullable=False)
    passing_percentage = Column(Float, nullable=False, default=40.0)
    negative_marking_enabled = Column(Boolean, nullable=False, default=False)
    negative_marking_deduction = Column(Float, nullable=False, default=0.25)
    is_published = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    exam_questions = relationship(
        "ExamQuestion",
        back_populates="exam",
        order_by="ExamQuestion.order_index",
        cascade="all, delete-orphan",
    )
    submissions = relationship(
        "Submission", back_populates="exam", cascade="all, delete-orphan"
    )


class ExamQuestion(Base):
    """Association table mapping questions to examinations in deterministic order."""

    __tablename__ = "exam_questions"
    __table_args__ = (
        UniqueConstraint("exam_id", "question_id", name="uq_exam_question"),
    )

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(
        Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False, index=True
    )
    question_id = Column(
        Integer,
        ForeignKey("questions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    order_index = Column(Integer, nullable=False, default=0)

    exam = relationship("Exam", back_populates="exam_questions")
    question = relationship("Question", back_populates="exam_links")


class Submission(Base):
    """Tracks a student's attempt and submitted answers for an examination."""

    __tablename__ = "submissions"
    __table_args__ = (
        UniqueConstraint("student_id", "exam_id", name="uq_student_exam"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    exam_id = Column(
        Integer, ForeignKey("exams.id", ondelete="CASCADE"), nullable=False, index=True
    )
    submitted_answers = Column(Text, nullable=False, default="{}")
    start_time = Column(DateTime, nullable=False, default=utcnow)
    submission_time = Column(DateTime, nullable=True)
    attempt_status = Column(String(20), nullable=False, default="in_progress")

    student = relationship("User", back_populates="submissions")
    exam = relationship("Exam", back_populates="submissions")
    result = relationship(
        "Result",
        back_populates="submission",
        uselist=False,
        cascade="all, delete-orphan",
    )


class Result(Base):
    """Evaluated examination outcome for a submission."""

    __tablename__ = "results"

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(
        Integer,
        ForeignKey("submissions.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    total_marks = Column(Float, nullable=False)
    marks_obtained = Column(Float, nullable=False)
    correct_answers = Column(Integer, nullable=False)
    incorrect_answers = Column(Integer, nullable=False)
    unanswered_questions = Column(Integer, nullable=False)
    percentage = Column(Float, nullable=False)
    pass_fail_status = Column(String(10), nullable=False)
    grading_status = Column(String(25), nullable=False, default="evaluated")
    question_scores = Column(Text, nullable=False, default="{}")
    evaluated_at = Column(DateTime, nullable=False, default=utcnow)

    submission = relationship("Submission", back_populates="result")
