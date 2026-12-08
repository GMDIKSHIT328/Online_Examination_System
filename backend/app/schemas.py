"""Pydantic v2 request and response schemas with strict validation."""

from datetime import datetime
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


# --- Authentication & Users ---

class UserOut(BaseModel):
    id: int
    name: str
    username: Optional[str] = None
    student_id: Optional[str] = None
    email: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AdminLoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80)
    password: str = Field(..., min_length=1, max_length=128)


class StudentRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    student_id: str = Field(..., min_length=2, max_length=60)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    confirm_password: str = Field(..., min_length=6, max_length=128)

    @field_validator("name", "student_id")
    @classmethod
    def strip_non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field must not be blank.")
        return cleaned

    @model_validator(mode="after")
    def passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Password and confirm password do not match.")
        return self


class StudentLoginRequest(BaseModel):
    identifier: Optional[str] = Field(default=None, max_length=160)
    email: Optional[str] = Field(default=None, max_length=160)
    student_id: Optional[str] = Field(default=None, max_length=60)
    password: str = Field(..., min_length=1, max_length=128)

    @model_validator(mode="after")
    def validate_identifier(self):
        login_id = (self.identifier or self.email or self.student_id or "").strip()
        if not login_id:
            raise ValueError("Provide email address or student ID to log in.")
        self.identifier = login_id
        return self


# --- Questions ---

OptionKey = Literal["A", "B", "C", "D"]


class QuestionBase(BaseModel):
    question_text: str = Field(..., min_length=3, max_length=4000)
    option_a: str = Field(..., min_length=1, max_length=500)
    option_b: str = Field(..., min_length=1, max_length=500)
    option_c: str = Field(..., min_length=1, max_length=500)
    option_d: str = Field(..., min_length=1, max_length=500)
    correct_answer: OptionKey
    marks: float = Field(default=1.0, gt=0, le=100)

    @field_validator(
        "question_text", "option_a", "option_b", "option_c", "option_d"
    )
    @classmethod
    def clean_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Text field cannot be empty.")
        return cleaned

    @field_validator("correct_answer", mode="before")
    @classmethod
    def normalize_answer(cls, v: str) -> str:
        if isinstance(v, str):
            return v.strip().upper()
        return v


class QuestionCreate(QuestionBase):
    exam_ids: List[int] = Field(default_factory=list)


class QuestionUpdate(BaseModel):
    question_text: Optional[str] = Field(default=None, min_length=3, max_length=4000)
    option_a: Optional[str] = Field(default=None, min_length=1, max_length=500)
    option_b: Optional[str] = Field(default=None, min_length=1, max_length=500)
    option_c: Optional[str] = Field(default=None, min_length=1, max_length=500)
    option_d: Optional[str] = Field(default=None, min_length=1, max_length=500)
    correct_answer: Optional[OptionKey] = None
    marks: Optional[float] = Field(default=None, gt=0, le=100)
    exam_ids: Optional[List[int]] = None

    @field_validator("correct_answer", mode="before")
    @classmethod
    def normalize_answer(cls, v: Optional[str]) -> Optional[str]:
        if isinstance(v, str):
            return v.strip().upper()
        return v


class QuestionAdminOut(BaseModel):
    id: int
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    correct_answer: OptionKey
    marks: float
    exam_ids: List[int] = Field(default_factory=list)
    created_at: datetime

    model_config = {"from_attributes": True}


class QuestionStudentOut(BaseModel):
    """Student-facing question representation without exposing correct_answer."""

    id: int
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    marks: float

    model_config = {"from_attributes": True}


# --- Examinations ---

class ExamBase(BaseModel):
    exam_name: str = Field(..., min_length=2, max_length=200)
    description: str = Field(default="", max_length=2000)
    duration_minutes: int = Field(..., ge=1, le=600)
    passing_percentage: float = Field(default=40.0, ge=0, le=100)
    negative_marking_enabled: bool = False
    negative_marking_deduction: float = Field(default=0.25, ge=0, le=50)
    is_published: bool = False

    @field_validator("exam_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Examination name cannot be blank.")
        return cleaned


class ExamCreate(ExamBase):
    question_ids: List[int] = Field(default_factory=list)


class ExamUpdate(BaseModel):
    exam_name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=600)
    passing_percentage: Optional[float] = Field(default=None, ge=0, le=100)
    negative_marking_enabled: Optional[bool] = None
    negative_marking_deduction: Optional[float] = Field(default=None, ge=0, le=50)
    is_published: Optional[bool] = None
    question_ids: Optional[List[int]] = None


class ExamSummaryOut(BaseModel):
    id: int
    exam_name: str
    description: str
    duration_minutes: int
    passing_percentage: float
    negative_marking_enabled: bool
    negative_marking_deduction: float
    is_published: bool
    total_questions: int
    total_marks: float
    attempt_count: Optional[int] = None
    student_attempt_status: Optional[str] = None
    student_submission_id: Optional[int] = None
    created_at: datetime


class ExamAdminDetailOut(ExamSummaryOut):
    questions: List[QuestionAdminOut] = Field(default_factory=list)


class ExamStudentDetailOut(ExamSummaryOut):
    questions: List[QuestionStudentOut] = Field(default_factory=list)


# --- Submissions & Attempts ---

class StartExamResponse(BaseModel):
    submission_id: int
    exam: ExamSummaryOut
    questions: List[QuestionStudentOut]
    start_time: datetime
    remaining_seconds: int
    saved_answers: Dict[str, str] = Field(default_factory=dict)


class ProgressSaveRequest(BaseModel):
    answers: Dict[str, Optional[str]] = Field(default_factory=dict)


class SubmitExamRequest(BaseModel):
    answers: Dict[str, Optional[str]] = Field(default_factory=dict)


# --- Results ---

class ResultOut(BaseModel):
    result_id: int
    submission_id: int
    exam_id: int
    exam_name: str
    student_user_id: int
    student_name: str
    student_id: str
    total_questions: int
    correct_answers: int
    incorrect_answers: int
    unanswered_questions: int
    total_marks: float
    marks_obtained: float
    percentage: float
    passing_percentage: float
    pass_fail_status: str
    negative_marking_enabled: bool
    negative_marking_deduction: float
    start_time: datetime
    submission_time: datetime


class QuestionEvaluationDetail(BaseModel):
    question_id: int
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    marks: float
    selected_answer: Optional[str] = None
    correct_answer: Optional[str] = None  # Only populated for admin
    outcome: Literal["correct", "incorrect", "unanswered"]
    marks_awarded: float


class DetailedResultOut(ResultOut):
    question_breakdown: List[QuestionEvaluationDetail] = Field(default_factory=list)


# --- Admin Dashboard & Students ---

class RecentActivityItem(BaseModel):
    submission_id: int
    student_name: str
    student_id: str
    exam_name: str
    marks_obtained: float
    total_marks: float
    percentage: float
    pass_fail_status: str
    submission_time: datetime


class AdminDashboardOut(BaseModel):
    total_students: int
    total_exams: int
    published_exams: int
    total_questions: int
    total_attempts: int
    recent_activity: List[RecentActivityItem]


class StudentSummaryOut(BaseModel):
    id: int
    name: str
    student_id: str
    email: str
    created_at: datetime
    exams_attempted: int
    average_percentage: Optional[float] = None


class StudentDetailOut(StudentSummaryOut):
    results: List[ResultOut] = Field(default_factory=list)
