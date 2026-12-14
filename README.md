# Online Examination Evaluation System

A full-stack Online Examination Evaluation System with separate Administrator and Student portals, JWT authentication, role-based access control, timed MCQ assessments, and automatic evaluation.

## Technology Stack

- **Frontend:** React.js (Vite), HTML5, CSS3, JavaScript (REST via Fetch API)
- **Backend:** Python, FastAPI, SQLAlchemy, Pydantic, PyJWT, bcrypt
- **Database:** SQLite (`online_examination.db`)

## Project Structure

```
Online_Examination_System/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── auth.py
│   │   ├── dependencies.py
│   │   ├── evaluation.py
│   │   └── routes/
│   │       ├── authentication.py
│   │       ├── questions.py
│   │       ├── exams.py
│   │       ├── submissions.py
│   │       ├── results.py
│   │       └── students.py
│   ├── tests/
│   │   └── test_system.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## Key Features

- **Separate Admin & Student Portals:** Dedicated login routes, JWT authentication, bcrypt password hashing, and strict role-based access control.
- **Multiple Question Formats:** Supports **Multiple Choice (MCQ)**, **Short Answer** (with optional comma-separated expected answers for auto-matching), and **Long Answer (Descriptive)** questions with optional model rubrics.
- **Admin Dashboard:** Overview metrics, recent activity, question bank management (filterable by type, create/edit/delete/assign to exams), exam builder (duration, passing percentage, optional negative marking on MCQs, publish/unpublish), manual subjective grading (`PUT /admin/results/{submission_id}/grade`), student directory, performance filtering/sorting, and CSV export.
- **Student Dashboard & Exam Interface:** Registration with unique Student ID and email validation, published exam cards, one-question-at-a-time runner (radio buttons for MCQs, text input for short answers, textarea with word count for long answers), question palette, countdown timer with automatic submission on expiry, progress auto-save, review modal, and instant evaluation results.
- **Automated & Manual Evaluation:** Auto-grades MCQs (with optional negative marking) and keyed Short Answers immediately, marks un-keyed Short/Long responses as `pending_review`, enforces maximum marks caps, and blocks duplicate submissions.

## Default Credentials

- **Admin Username:** `admin`
- **Admin Password:** `admin003`
- **Student Accounts:** There is no default student account; register a new student via `/student/register` (`POST /auth/student/register`).

The SQLite database tables and hashed default administrator account are initialized automatically when the FastAPI backend starts.

## Running the Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Backend API runs at `http://127.0.0.1:8000` (Scalar UI at `http://127.0.0.1:8000/scalar`, Swagger UI at `http://127.0.0.1:8000/docs`, ReDoc at `http://127.0.0.1:8000/redoc`).

### Running Backend Tests

```bash
cd backend
.venv/bin/pytest -v tests/test_system.py
```

## Running the Frontend

> Requires Node.js (v18+) and npm.

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`. Set `VITE_API_URL` if your FastAPI backend runs on a non-default host/port.

## Implemented API Endpoints

### Authentication
- `POST /auth/admin/register`
- `POST /auth/admin/login`
- `POST /auth/student/register`
- `POST /auth/student/login`
- `GET /auth/me`

### Questions (Admin Only)
- `GET /questions`
- `POST /admin/questions`
- `PUT /admin/questions/{question_id}`
- `DELETE /admin/questions/{question_id}`

### Examinations
- `GET /admin/dashboard` (Admin)
- `POST /admin/exams` (Admin)
- `GET /exams` (Admin: all exams; Student: published exams only)
- `GET /exams/{exam_id}` (Admin: full details; Student: without correct answers)
- `PUT /admin/exams/{exam_id}` (Admin)
- `DELETE /admin/exams/{exam_id}` (Admin, only when zero attempts exist)

### Submissions (Student Only)
- `POST /exams/{exam_id}/start`
- `PUT /exams/{exam_id}/progress`
- `POST /exams/{exam_id}/submit`

### Results & Students
- `GET /student/results`
- `GET /student/results/{submission_id}`
- `GET /admin/results`
- `GET /admin/results/export`
- `GET /admin/results/{submission_id}`
- `PUT /admin/results/{submission_id}/grade`
- `GET /admin/students`
- `GET /admin/students/{student_id}`

## Publishing to GitHub

This project is pre-initialized as a Git repository (`main` branch). To push it to your GitHub account:

```bash
git remote add origin https://github.com/<your-username>/Online_Examination_System.git
git push -u origin main
```
