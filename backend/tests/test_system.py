"""Comprehensive end-to-end integration tests for the Online Examination Evaluation System."""

from datetime import timedelta
import os
import sys

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.auth import initialize_default_admin
from app.database import Base, get_db
from app.main import app
from app.models import Submission, utcnow


@pytest.fixture()
def client_and_session(tmp_path):
    db_file = tmp_path / "test_exam.db"
    engine = create_engine(
        f"sqlite:///{db_file}", connect_args={"check_same_thread": False}
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    initialize_default_admin(db)
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client, TestingSessionLocal
    app.dependency_overrides.clear()


def _admin_headers(client: TestClient) -> dict:
    resp = client.post(
        "/auth/admin/login",
        json={"username": "admin", "password": "admin003"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "password_hash" not in data["user"]
    return {"Authorization": f"Bearer {data['access_token']}"}


def _register_and_login_student(
    client: TestClient,
    name: str = "Alice Johnson",
    student_id: str = "STU101",
    email: str = "alice@university.edu",
    password: str = "pass1234",
) -> tuple[dict, dict]:
    reg = client.post(
        "/auth/student/register",
        json={
            "name": name,
            "student_id": student_id,
            "email": email,
            "password": password,
            "confirm_password": password,
        },
    )
    assert reg.status_code == 201
    user_data = reg.json()
    assert "password_hash" not in user_data

    login = client.post(
        "/auth/student/login",
        json={"identifier": email, "password": password},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, user_data


def test_authentication_and_rbac(client_and_session):
    client, _ = client_and_session

    # Scalar interactive API docs available
    scalar_resp = client.get("/scalar")
    assert scalar_resp.status_code == 200
    assert "scalar" in scalar_resp.text.lower()

    # Unauthenticated blocked
    assert client.get("/questions").status_code == 401
    assert client.get("/admin/results").status_code == 401
    assert client.get("/student/results").status_code == 401

    # Wrong admin password rejected
    bad_admin = client.post(
        "/auth/admin/login", json={"username": "admin", "password": "wrong"}
    )
    assert bad_admin.status_code == 401

    # Default admin works
    admin_hdrs = _admin_headers(client)
    assert client.get("/admin/dashboard", headers=admin_hdrs).status_code == 200

    # Creating a new admin account and logging in with the entered password
    bad_admin_reg = client.post(
        "/auth/admin/register",
        json={
            "name": "Prof Rao",
            "username": "prof_rao",
            "email": "rao@university.edu",
            "password": "myAdminPass99",
            "confirm_password": "differentPassword",
        },
    )
    assert bad_admin_reg.status_code == 422

    new_admin = client.post(
        "/auth/admin/register",
        json={
            "name": "Prof Rao",
            "username": "prof_rao",
            "email": "rao@university.edu",
            "password": "myAdminPass99",
            "confirm_password": "myAdminPass99",
        },
    )
    assert new_admin.status_code == 201
    assert new_admin.json()["role"] == "admin"
    assert "password_hash" not in new_admin.json()

    # Duplicate admin username rejected
    dup_admin = client.post(
        "/auth/admin/register",
        json={
            "name": "Another Admin",
            "username": "PROF_RAO",
            "email": "otheradmin@university.edu",
            "password": "myAdminPass99",
            "confirm_password": "myAdminPass99",
        },
    )
    assert dup_admin.status_code == 400

    # Wrong password rejected for new admin
    wrong_new_admin = client.post(
        "/auth/admin/login",
        json={"username": "prof_rao", "password": "wrongPassword"},
    )
    assert wrong_new_admin.status_code == 401

    # Login succeeds with password entered at creation time (by username and email)
    new_admin_login = client.post(
        "/auth/admin/login",
        json={"username": "prof_rao", "password": "myAdminPass99"},
    )
    assert new_admin_login.status_code == 200
    new_admin_hdrs = {
        "Authorization": f"Bearer {new_admin_login.json()['access_token']}"
    }
    assert client.get("/admin/dashboard", headers=new_admin_hdrs).status_code == 200

    new_admin_email_login = client.post(
        "/auth/admin/login",
        json={"username": "rao@university.edu", "password": "myAdminPass99"},
    )
    assert new_admin_email_login.status_code == 200

    # Student registration validation & duplicate prevention
    mismatch = client.post(
        "/auth/student/register",
        json={
            "name": "Bob",
            "student_id": "STU200",
            "email": "bob@uni.edu",
            "password": "secret12",
            "confirm_password": "different",
        },
    )
    assert mismatch.status_code == 422

    stu_hdrs, _ = _register_and_login_student(client)

    dup_id = client.post(
        "/auth/student/register",
        json={
            "name": "Alice Clone",
            "student_id": "stu101",
            "email": "other@university.edu",
            "password": "pass1234",
            "confirm_password": "pass1234",
        },
    )
    assert dup_id.status_code == 400

    dup_email = client.post(
        "/auth/student/register",
        json={
            "name": "Alice Clone",
            "student_id": "STU999",
            "email": "ALICE@university.edu",
            "password": "pass1234",
            "confirm_password": "pass1234",
        },
    )
    assert dup_email.status_code == 400

    # Login by Student ID works too
    login_by_id = client.post(
        "/auth/student/login",
        json={"student_id": "STU101", "password": "pass1234"},
    )
    assert login_by_id.status_code == 200

    # Student blocked from admin endpoints
    assert client.get("/questions", headers=stu_hdrs).status_code == 403
    assert client.get("/admin/results", headers=stu_hdrs).status_code == 403
    assert client.get("/admin/students", headers=stu_hdrs).status_code == 403
    assert (
        client.post(
            "/admin/questions",
            headers=stu_hdrs,
            json={
                "question_text": "Hack?",
                "option_a": "1",
                "option_b": "2",
                "option_c": "3",
                "option_d": "4",
                "correct_answer": "A",
                "marks": 1,
            },
        ).status_code
        == 403
    )


def test_full_exam_workflow_default_and_negative_marking(client_and_session):
    client, _ = client_and_session
    admin_hdrs = _admin_headers(client)

    # 1. Create 4 questions
    q_ids = []
    for i, ans in enumerate(["A", "B", "C", "D"], start=1):
        resp = client.post(
            "/admin/questions",
            headers=admin_hdrs,
            json={
                "question_text": f"UNIX Question {i}?",
                "option_a": "Opt A",
                "option_b": "Opt B",
                "option_c": "Opt C",
                "option_d": "Opt D",
                "correct_answer": ans,
                "marks": 1.0,
            },
        )
        assert resp.status_code == 201
        q_ids.append(resp.json()["id"])

    # Edit question 1 and verify
    upd = client.put(
        f"/admin/questions/{q_ids[0]}",
        headers=admin_hdrs,
        json={"question_text": "Updated UNIX Question 1?"},
    )
    assert upd.status_code == 200
    assert upd.json()["question_text"] == "Updated UNIX Question 1?"

    # 2. Create draft exam & verify student cannot see draft
    draft_exam = client.post(
        "/admin/exams",
        headers=admin_hdrs,
        json={
            "exam_name": "Draft Exam",
            "description": "Hidden draft",
            "duration_minutes": 15,
            "passing_percentage": 50,
            "negative_marking_enabled": False,
            "negative_marking_deduction": 0.25,
            "is_published": False,
            "question_ids": q_ids[:2],
        },
    )
    assert draft_exam.status_code == 201
    draft_id = draft_exam.json()["id"]

    # 3. Create published exam with negative marking enabled (-0.25)
    neg_exam = client.post(
        "/admin/exams",
        headers=admin_hdrs,
        json={
            "exam_name": "UNIX Systems Midterm",
            "description": "Core UNIX shell and process management",
            "duration_minutes": 30,
            "passing_percentage": 40,
            "negative_marking_enabled": True,
            "negative_marking_deduction": 0.25,
            "is_published": True,
            "question_ids": q_ids,
        },
    )
    assert neg_exam.status_code == 201
    neg_exam_id = neg_exam.json()["id"]
    assert neg_exam.json()["total_marks"] == 4.0

    # Student 1 & Student 2 register
    stu1_hdrs, _ = _register_and_login_student(
        client, "Alice Johnson", "STU101", "alice@uni.edu"
    )
    stu2_hdrs, _ = _register_and_login_student(
        client, "Bob Smith", "STU102", "bob@uni.edu"
    )

    # Student only sees published exam, not draft
    visible = client.get("/exams", headers=stu1_hdrs).json()
    assert len(visible) == 1
    assert visible[0]["id"] == neg_exam_id

    # Correct answers must NOT be exposed in student exam detail or start response
    detail = client.get(f"/exams/{neg_exam_id}", headers=stu1_hdrs).json()
    for q in detail["questions"]:
        assert "correct_answer" not in q

    started = client.post(f"/exams/{neg_exam_id}/start", headers=stu1_hdrs)
    assert started.status_code == 200
    start_data = started.json()
    for q in start_data["questions"]:
        assert "correct_answer" not in q

    # Save progress mid-exam
    prog = client.put(
        f"/exams/{neg_exam_id}/progress",
        headers=stu1_hdrs,
        json={"answers": {str(q_ids[0]): "A"}},
    )
    assert prog.status_code == 200

    # Student 1 answers: 2 correct (+2), 1 wrong (-0.25), 1 unanswered (0) => 1.75 / 4 = 43.75% (Pass >= 40%)
    submit1 = client.post(
        f"/exams/{neg_exam_id}/submit",
        headers=stu1_hdrs,
        json={
            "answers": {
                str(q_ids[0]): "A",  # correct
                str(q_ids[1]): "B",  # correct
                str(q_ids[2]): "A",  # wrong (correct is C)
            }
        },
    )
    assert submit1.status_code == 200
    res1 = submit1.json()
    assert res1["marks_obtained"] == 1.75
    assert res1["total_marks"] == 4.0
    assert res1["correct_answers"] == 2
    assert res1["incorrect_answers"] == 1
    assert res1["unanswered_questions"] == 1
    assert res1["percentage"] == 43.75
    assert res1["pass_fail_status"] == "Pass"
    sub1_id = res1["submission_id"]

    # Duplicate submission blocked
    dup_submit = client.post(
        f"/exams/{neg_exam_id}/submit",
        headers=stu1_hdrs,
        json={"answers": {str(q_ids[0]): "A"}},
    )
    assert dup_submit.status_code == 400

    # Restart after submit blocked
    restart = client.post(f"/exams/{neg_exam_id}/start", headers=stu1_hdrs)
    assert restart.status_code == 400

    # Student 2 cannot view Student 1's result
    forbidden = client.get(f"/student/results/{sub1_id}", headers=stu2_hdrs)
    assert forbidden.status_code == 403

    # Admin cannot delete exam that has attempts
    del_used = client.delete(f"/admin/exams/{neg_exam_id}", headers=admin_hdrs)
    assert del_used.status_code == 400

    # Admin CAN delete draft exam that has zero attempts
    del_draft = client.delete(f"/admin/exams/{draft_id}", headers=admin_hdrs)
    assert del_draft.status_code == 200

    # Admin results filtering, sorting, CSV export, student detail
    all_res = client.get(
        "/admin/results?search=STU101&sort_by=marks&sort_order=desc",
        headers=admin_hdrs,
    )
    assert all_res.status_code == 200
    assert len(all_res.json()) == 1

    csv_resp = client.get("/admin/results/export", headers=admin_hdrs)
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    assert "Alice Johnson" in csv_resp.text

    stu_detail = client.get("/admin/students/STU101", headers=admin_hdrs)
    assert stu_detail.status_code == 200
    assert stu_detail.json()["exams_attempted"] == 1


def test_timer_expiry_auto_submission(client_and_session):
    client, SessionLocal = client_and_session
    admin_hdrs = _admin_headers(client)

    q_resp = client.post(
        "/admin/questions",
        headers=admin_hdrs,
        json={
            "question_text": "Which command lists files?",
            "option_a": "ls",
            "option_b": "cd",
            "option_c": "mv",
            "option_d": "rm",
            "correct_answer": "A",
            "marks": 2.0,
        },
    )
    q_id = q_resp.json()["id"]

    exam_resp = client.post(
        "/admin/exams",
        headers=admin_hdrs,
        json={
            "exam_name": "Quick Quiz",
            "description": "1 minute quiz",
            "duration_minutes": 1,
            "passing_percentage": 50,
            "negative_marking_enabled": False,
            "negative_marking_deduction": 0.25,
            "is_published": True,
            "question_ids": [q_id],
        },
    )
    exam_id = exam_resp.json()["id"]

    stu_hdrs, _ = _register_and_login_student(
        client, "Timer Tester", "STU500", "timer@uni.edu"
    )
    start_resp = client.post(f"/exams/{exam_id}/start", headers=stu_hdrs)
    assert start_resp.status_code == 200
    sub_id = start_resp.json()["submission_id"]

    # Save an answer before expiry
    client.put(
        f"/exams/{exam_id}/progress",
        headers=stu_hdrs,
        json={"answers": {str(q_id): "A"}},
    )

    # Simulate elapsed time > duration_minutes
    db = SessionLocal()
    sub = db.query(Submission).filter(Submission.id == sub_id).first()
    sub.start_time = utcnow() - timedelta(minutes=2)
    db.commit()
    db.close()

    # Re-opening /start detects expiry and auto-submits saved answers
    expired_start = client.post(f"/exams/{exam_id}/start", headers=stu_hdrs)
    assert expired_start.status_code == 400

    my_results = client.get("/student/results", headers=stu_hdrs).json()
    assert len(my_results) == 1
    assert my_results[0]["marks_obtained"] == 2.0
    assert my_results[0]["pass_fail_status"] == "Pass"


def test_default_marking_question_assignment_and_deletion_guards(client_and_session):
    client, _ = client_and_session
    admin_hdrs = _admin_headers(client)

    # Create an exam first (unpublished)
    exam_resp = client.post(
        "/admin/exams",
        headers=admin_hdrs,
        json={
            "exam_name": "UNIX File Permissions",
            "description": "chmod, chown, umask",
            "duration_minutes": 20,
            "passing_percentage": 60,
            "negative_marking_enabled": False,
            "negative_marking_deduction": 0.25,
            "is_published": False,
            "question_ids": [],
        },
    )
    assert exam_resp.status_code == 201
    exam_id = exam_resp.json()["id"]

    # Cannot publish an exam with zero questions
    empty_pub = client.put(
        f"/admin/exams/{exam_id}",
        headers=admin_hdrs,
        json={"is_published": True},
    )
    assert empty_pub.status_code == 400

    # Create two questions and assign them directly via exam_ids
    q1 = client.post(
        "/admin/questions",
        headers=admin_hdrs,
        json={
            "question_text": "What does chmod 755 set for owner?",
            "option_a": "rwx",
            "option_b": "rw-",
            "option_c": "r-x",
            "option_d": "r--",
            "correct_answer": "A",
            "marks": 1.0,
            "exam_ids": [exam_id],
        },
    )
    assert q1.status_code == 201
    q1_id = q1.json()["id"]

    q2 = client.post(
        "/admin/questions",
        headers=admin_hdrs,
        json={
            "question_text": "Which command changes file ownership?",
            "option_a": "chmod",
            "option_b": "chown",
            "option_c": "chgrp",
            "option_d": "umask",
            "correct_answer": "B",
            "marks": 2.0,
            "exam_ids": [exam_id],
        },
    )
    assert q2.status_code == 201
    q2_id = q2.json()["id"]

    # Publish the exam now that it has questions
    pub = client.put(
        f"/admin/exams/{exam_id}",
        headers=admin_hdrs,
        json={"is_published": True},
    )
    assert pub.status_code == 200
    assert pub.json()["total_marks"] == 3.0

    # Student registers, attends, gets 1 wrong + 1 right under default marking (0 penalty)
    stu_hdrs, _ = _register_and_login_student(
        client, "Charlie Lee", "STU777", "charlie@uni.edu"
    )
    assert client.post(f"/exams/{exam_id}/start", headers=stu_hdrs).status_code == 200

    sub = client.post(
        f"/exams/{exam_id}/submit",
        headers=stu_hdrs,
        json={
            "answers": {
                str(q1_id): "D",  # wrong -> 0 marks (negative marking disabled)
                str(q2_id): "B",  # right -> +2.0 marks
            }
        },
    )
    assert sub.status_code == 200
    res = sub.json()
    assert res["marks_obtained"] == 2.0
    assert res["total_marks"] == 3.0
    assert res["percentage"] == 66.67
    assert res["pass_fail_status"] == "Pass"

    # Question used in an exam with attempts cannot be deleted
    del_q = client.delete(f"/admin/questions/{q1_id}", headers=admin_hdrs)
    assert del_q.status_code == 400


def test_short_and_long_questions_with_auto_and_manual_grading(client_and_session):
    client, _ = client_and_session
    admin_hdrs = _admin_headers(client)

    # 1. Create MCQ (2 marks), Short with expected_answer (2 marks), Short without key (2 marks), Long (4 marks) => Total 10 marks
    q_mcq = client.post(
        "/admin/questions",
        headers=admin_hdrs,
        json={
            "question_type": "mcq",
            "question_text": "Which signal immediately kills a process?",
            "option_a": "SIGTERM",
            "option_b": "SIGKILL",
            "option_c": "SIGHUP",
            "option_d": "SIGINT",
            "correct_answer": "B",
            "marks": 2.0,
        },
    )
    assert q_mcq.status_code == 201

    q_short_auto = client.post(
        "/admin/questions",
        headers=admin_hdrs,
        json={
            "question_type": "short",
            "question_text": "Which UNIX command prints the current working directory?",
            "expected_answer": "pwd, print working directory",
            "marks": 2.0,
        },
    )
    assert q_short_auto.status_code == 201
    assert q_short_auto.json()["question_type"] == "short"

    q_short_manual = client.post(
        "/admin/questions",
        headers=admin_hdrs,
        json={
            "question_type": "short",
            "question_text": "Explain what a zombie process is in one sentence.",
            "marks": 2.0,
        },
    )
    assert q_short_manual.status_code == 201

    q_long = client.post(
        "/admin/questions",
        headers=admin_hdrs,
        json={
            "question_type": "long",
            "question_text": "Describe the UNIX process lifecycle including fork, exec, and wait.",
            "expected_answer": "Must cover fork(), exec(), wait(), and exit status.",
            "marks": 4.0,
        },
    )
    assert q_long.status_code == 201

    q_ids = [
        q_mcq.json()["id"],
        q_short_auto.json()["id"],
        q_short_manual.json()["id"],
        q_long.json()["id"],
    ]

    exam = client.post(
        "/admin/exams",
        headers=admin_hdrs,
        json={
            "exam_name": "Mixed Format UNIX Final",
            "description": "Includes MCQ, Short Answer, and Long Answer questions",
            "duration_minutes": 45,
            "passing_percentage": 60,
            "negative_marking_enabled": True,
            "negative_marking_deduction": 0.5,
            "is_published": True,
            "question_ids": q_ids,
        },
    )
    assert exam.status_code == 201
    exam_id = exam.json()["id"]
    assert exam.json()["total_marks"] == 10.0

    stu_hdrs, _ = _register_and_login_student(
        client, "Dana Patel", "STU888", "dana@uni.edu"
    )

    # Start exam: verify neither correct_answer nor expected_answer is exposed
    started = client.post(f"/exams/{exam_id}/start", headers=stu_hdrs)
    assert started.status_code == 200
    for q in started.json()["questions"]:
        assert "correct_answer" not in q
        assert "expected_answer" not in q

    # Save progress with multi-word short and long text
    prog = client.put(
        f"/exams/{exam_id}/progress",
        headers=stu_hdrs,
        json={
            "answers": {
                str(q_ids[0]): "B",
                str(q_ids[1]): "  PWD ",
                str(q_ids[2]): "A terminated child whose parent has not called wait().",
                str(q_ids[3]): "fork() creates a child process, exec() replaces its image, and wait() reaps it.",
            }
        },
    )
    assert prog.status_code == 200
    assert prog.json()["answered_count"] == 4

    # Submit exam: MCQ (+2) + auto short (+2) = 4/10, grading_status = pending_review
    sub = client.post(
        f"/exams/{exam_id}/submit",
        headers=stu_hdrs,
        json={
            "answers": {
                str(q_ids[0]): "B",
                str(q_ids[1]): "pwd",
                str(q_ids[2]): "A terminated child whose parent has not called wait().",
                str(q_ids[3]): "fork() creates a child process, exec() replaces its image, and wait() reaps it.",
            }
        },
    )
    assert sub.status_code == 200
    res = sub.json()
    sub_id = res["submission_id"]
    assert res["marks_obtained"] == 4.0
    assert res["total_marks"] == 10.0
    assert res["grading_status"] == "pending_review"
    assert res["pass_fail_status"] == "Fail"

    # Reject out-of-bounds manual grade
    bad_grade = client.put(
        f"/admin/results/{sub_id}/grade",
        headers=admin_hdrs,
        json={
            "grades": [
                {"question_id": q_ids[3], "marks_awarded": 10.0}
            ]
        },
    )
    assert bad_grade.status_code == 400

    # Admin grades the un-keyed short (2/2) and long (3.5/4) => 4 + 2 + 3.5 = 9.5 / 10 = 95% (Pass)
    graded = client.put(
        f"/admin/results/{sub_id}/grade",
        headers=admin_hdrs,
        json={
            "grades": [
                {
                    "question_id": q_ids[1],
                    "marks_awarded": 2.0,
                    "feedback": "Exact command.",
                },
                {
                    "question_id": q_ids[2],
                    "marks_awarded": 2.0,
                    "feedback": "Clear definition.",
                },
                {
                    "question_id": q_ids[3],
                    "marks_awarded": 3.5,
                    "feedback": "Great overview; mention exit status codes too.",
                },
            ]
        },
    )
    assert graded.status_code == 200
    final_res = graded.json()
    assert final_res["marks_obtained"] == 9.5
    assert final_res["percentage"] == 95.0
    assert final_res["pass_fail_status"] == "Pass"
    assert final_res["grading_status"] == "evaluated"

    # Student sees updated grade and feedback, still without expected_answer
    stu_view = client.get(f"/student/results/{sub_id}", headers=stu_hdrs).json()
    assert stu_view["marks_obtained"] == 9.5
    assert stu_view["grading_status"] == "evaluated"
    long_item = [
        item for item in stu_view["question_breakdown"] if item["question_id"] == q_ids[3]
    ][0]
    assert long_item["feedback"] == "Great overview; mention exit status codes too."
    assert long_item["expected_answer"] is None


