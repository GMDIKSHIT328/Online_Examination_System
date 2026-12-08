import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ConfirmModal from "../components/ConfirmModal";
import { ClockIcon } from "../components/Icons";
import { api } from "../services/api";

function formatTimer(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n) => String(n).padStart(2, "0");
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

function countWords(text) {
  const trimmed = (text || "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const TYPE_LABELS = {
  mcq: "Multiple Choice",
  short: "Short Answer",
  long: "Long Answer",
};

export default function ExamInterface() {
  const { examId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [autoSubmittedNotice, setAutoSubmittedNotice] = useState(false);

  const answersRef = useRef({});
  const submittingRef = useRef(false);
  const saveTimerRef = useRef(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const initExam = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await api.startExam(examId);
        if (!active) return;
        setExam(data.exam);
        setQuestions(data.questions || []);
        setAnswers(data.saved_answers || {});
        answersRef.current = data.saved_answers || {};
        setRemainingSeconds(data.remaining_seconds);
      } catch (err) {
        if (!active) return;
        setError(err.message || "Unable to start examination.");
      } finally {
        if (active) setLoading(false);
      }
    };
    initExam();
    return () => {
      active = false;
    };
  }, [examId]);

  const executeSubmission = async (isAuto = false) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSubmitting(true);
    setConfirmOpen(false);
    setReviewOpen(false);
    try {
      const result = await api.submitExam(examId, answersRef.current);
      setSubmittedResult(result);
      if (isAuto) {
        setAutoSubmittedNotice(true);
      }
    } catch (err) {
      setError(err.message || "Failed to submit examination.");
      submittingRef.current = false;
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (loading || error || submittedResult || !exam) return;

    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          executeSubmission(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [loading, error, submittedResult, exam]);

  const handleSelectOption = (questionId, optionKey) => {
    const updated = { ...answers, [String(questionId)]: optionKey };
    setAnswers(updated);
    answersRef.current = updated;
    api.saveExamProgress(examId, updated).catch(() => {});
  };

  const handleTextAnswerChange = (questionId, textValue) => {
    const updated = { ...answers };
    if (textValue.trim() === "" && textValue === "") {
      delete updated[String(questionId)];
    } else {
      updated[String(questionId)] = textValue;
    }
    setAnswers(updated);
    answersRef.current = updated;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      api.saveExamProgress(examId, answersRef.current).catch(() => {});
    }, 500);
  };

  const handleClearOption = (questionId) => {
    const updated = { ...answers };
    delete updated[String(questionId)];
    setAnswers(updated);
    answersRef.current = updated;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    api.saveExamProgress(examId, updated).catch(() => {});
  };

  if (loading) {
    return (
      <div className="exam-runner">
        <div className="loading-box" style={{ marginTop: 80 }}>
          <div className="spinner" />
          <span>Preparing your examination session...</span>
        </div>
      </div>
    );
  }

  if (error && !submittedResult) {
    return (
      <div className="exam-runner">
        <div style={{ maxWidth: 560, margin: "80px auto", padding: 20 }}>
          <div className="card">
            <div className="card-body">
              <h2 style={{ marginBottom: 10 }}>Examination Unavailable</h2>
              <div className="alert alert-error">{error}</div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate("/student")}
              >
                Return to Student Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (submittedResult) {
    const passed = submittedResult.pass_fail_status === "Pass";
    const isPendingReview = submittedResult.grading_status === "pending_review";
    return (
      <div className="exam-runner">
        <header className="exam-topbar">
          <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>
            {submittedResult.exam_name} — Submission Recorded
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate("/student")}
          >
            Back to Dashboard
          </button>
        </header>

        <div style={{ maxWidth: 760, width: "100%", margin: "32px auto", padding: "0 16px" }}>
          {autoSubmittedNotice && (
            <div className="alert alert-info">
              Your examination timer expired. Your answers were automatically
              submitted and evaluated.
            </div>
          )}

          {isPendingReview && (
            <div className="alert alert-info">
              This examination includes subjective (short/long) responses that
              are pending instructor review. Objective questions have already been
              evaluated below, and your final score will update once grading is
              completed.
            </div>
          )}

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title" style={{ fontSize: "1.25rem" }}>
                  Examination Result Summary
                </h2>
                <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                  {submittedResult.student_name} ({submittedResult.student_id})
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span
                  className={`badge ${
                    isPendingReview ? "badge-amber" : "badge-blue"
                  }`}
                  style={{ fontSize: "0.85rem", padding: "6px 12px" }}
                >
                  {isPendingReview ? "Pending Manual Review" : "Fully Evaluated"}
                </span>
                <span
                  className={`badge ${passed ? "badge-green" : "badge-red"}`}
                  style={{ fontSize: "0.95rem", padding: "6px 16px" }}
                >
                  {submittedResult.pass_fail_status}
                </span>
              </div>
            </div>

            <div className="card-body">
              <div
                className="stats-grid"
                style={{
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                }}
              >
                <div className="stat-card">
                  <div>
                    <div className="stat-label">Marks Obtained</div>
                    <div className="stat-value">
                      {submittedResult.marks_obtained}
                    </div>
                    <div className="stat-sub">
                      Out of {submittedResult.total_marks}
                    </div>
                  </div>
                </div>

                <div className="stat-card">
                  <div>
                    <div className="stat-label">Percentage</div>
                    <div className="stat-value">{submittedResult.percentage}%</div>
                    <div className="stat-sub">
                      Pass mark: {submittedResult.passing_percentage}%
                    </div>
                  </div>
                </div>

                <div className="stat-card">
                  <div>
                    <div className="stat-label">Correct</div>
                    <div
                      className="stat-value"
                      style={{ color: "var(--success)" }}
                    >
                      {submittedResult.correct_answers}
                    </div>
                    <div className="stat-sub">
                      of {submittedResult.total_questions} questions
                    </div>
                  </div>
                </div>

                <div className="stat-card">
                  <div>
                    <div className="stat-label">Incorrect</div>
                    <div
                      className="stat-value"
                      style={{ color: "var(--danger)" }}
                    >
                      {submittedResult.incorrect_answers}
                    </div>
                    <div className="stat-sub">
                      Unanswered: {submittedResult.unanswered_questions}
                    </div>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  paddingTop: 12,
                  borderTop: "1px solid var(--border)",
                }}
              >
                <span style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                  Your attempt has been locked and recorded in your Student Results.
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate("/student")}
                >
                  Return to Student Dashboard
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const isAnsweredCheck = (q) => {
    const val = answers[String(q.id)];
    return typeof val === "string" && val.trim().length > 0;
  };
  const answeredCount = questions.filter(isAnsweredCheck).length;
  const unansweredCount = questions.length - answeredCount;
  const currentAnswer = currentQuestion
    ? answers[String(currentQuestion.id)] || ""
    : "";
  const currentType = currentQuestion?.question_type || "mcq";

  const optionEntries =
    currentQuestion && currentType === "mcq"
      ? [
          { key: "A", text: currentQuestion.option_a },
          { key: "B", text: currentQuestion.option_b },
          { key: "C", text: currentQuestion.option_c },
          { key: "D", text: currentQuestion.option_d },
        ]
      : [];

  return (
    <div className="exam-runner">
      <header className="exam-topbar">
        <div>
          <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>
            {exam?.exam_name}
          </div>
          <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
            Question {currentIndex + 1} of {questions.length} •{" "}
            {answeredCount} Answered • {unansweredCount} Unanswered
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div
            className={`timer-pill ${remainingSeconds <= 60 ? "warning" : ""}`}
          >
            <ClockIcon />
            <span>{formatTimer(remainingSeconds)}</span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setReviewOpen(true)}
          >
            Review Answers
          </button>
          <button
            type="button"
            className="btn btn-success btn-sm"
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
          >
            {submitting ? "Submitting..." : "Submit Examination"}
          </button>
        </div>
      </header>

      <div className="exam-workspace">
        {currentQuestion && (
          <section className="question-stage">
            <div className="question-stage-header">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span className="badge badge-blue">
                  Question {currentIndex + 1} / {questions.length}
                </span>
                <span className="badge badge-amber">
                  {TYPE_LABELS[currentType] || "MCQ"}
                </span>
              </div>
              <span className="badge badge-slate">
                Marks: {currentQuestion.marks}
              </span>
            </div>

            <div className="question-prompt">
              {currentQuestion.question_text}
            </div>

            {currentType === "mcq" && (
              <div className="options-stack">
                {optionEntries.map((opt) => {
                  const isSelected = currentAnswer === opt.key;
                  return (
                    <label
                      key={opt.key}
                      className={`option-label ${isSelected ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name={`question-${currentQuestion.id}`}
                        value={opt.key}
                        checked={isSelected}
                        onChange={() =>
                          handleSelectOption(currentQuestion.id, opt.key)
                        }
                      />
                      <span className="option-key">{opt.key}.</span>
                      <span>{opt.text}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {currentType === "short" && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor={`short-${currentQuestion.id}`}>
                  Your Short Answer
                </label>
                <input
                  id={`short-${currentQuestion.id}`}
                  type="text"
                  className="form-input"
                  placeholder="Type your concise answer here..."
                  value={currentAnswer}
                  onChange={(e) =>
                    handleTextAnswerChange(currentQuestion.id, e.target.value)
                  }
                  maxLength={1000}
                />
                <div
                  style={{
                    fontSize: "0.78rem",
                    color: "var(--text-muted)",
                    marginTop: 6,
                  }}
                >
                  {currentAnswer.length} / 1000 characters
                </div>
              </div>
            )}

            {currentType === "long" && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor={`long-${currentQuestion.id}`}>
                  Your Detailed Answer
                </label>
                <textarea
                  id={`long-${currentQuestion.id}`}
                  className="form-textarea"
                  rows={8}
                  style={{ minHeight: 200 }}
                  placeholder="Write your detailed response here..."
                  value={currentAnswer}
                  onChange={(e) =>
                    handleTextAnswerChange(currentQuestion.id, e.target.value)
                  }
                  maxLength={10000}
                />
                <div
                  style={{
                    fontSize: "0.78rem",
                    color: "var(--text-muted)",
                    marginTop: 6,
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>Words: {countWords(currentAnswer)}</span>
                  <span>{currentAnswer.length} / 10000 characters</span>
                </div>
              </div>
            )}

            <div className="question-nav-footer">
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                >
                  Previous
                </button>
                {currentAnswer.trim().length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleClearOption(currentQuestion.id)}
                  >
                    Clear Answer
                  </button>
                )}
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      setCurrentIndex((i) =>
                        Math.min(questions.length - 1, i + 1)
                      )
                    }
                  >
                    Next Question
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={() => setReviewOpen(true)}
                  >
                    Review & Submit
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        <aside className="palette-panel">
          <h3 style={{ fontSize: "0.95rem", fontWeight: 700 }}>
            Question Navigator
          </h3>
          <div className="palette-grid">
            {questions.map((q, idx) => {
              const isAnswered = isAnsweredCheck(q);
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  className={`palette-btn ${isAnswered ? "answered" : ""} ${
                    isCurrent ? "current" : ""
                  }`}
                  onClick={() => setCurrentIndex(idx)}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="palette-legend">
            <div>
              <span
                className="legend-dot"
                style={{
                  background: "var(--success-bg)",
                  border: "1px solid var(--success)",
                }}
              />
              Answered ({answeredCount})
            </div>
            <div>
              <span
                className="legend-dot"
                style={{
                  background: "var(--bg-subtle)",
                  border: "1px solid var(--border)",
                }}
              />
              Unanswered ({unansweredCount})
            </div>
          </div>

          <button
            type="button"
            className="btn btn-success"
            style={{ width: "100%", marginTop: 16 }}
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
          >
            Submit Examination
          </button>
        </aside>
      </div>

      {reviewOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-box modal-box-lg">
            <div className="modal-header">
              <h3>Review Your Answers</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setReviewOpen(false)}
              >
                Back to Exam
              </button>
            </div>
            <div className="modal-body">
              <div
                style={{
                  display: "flex",
                  gap: 16,
                  marginBottom: 16,
                  fontSize: "0.9rem",
                }}
              >
                <span className="badge badge-green">
                  Answered: {answeredCount}
                </span>
                <span className="badge badge-slate">
                  Unanswered: {unansweredCount}
                </span>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Type</th>
                      <th>Question</th>
                      <th>Your Response</th>
                      <th>Jump</th>
                    </tr>
                  </thead>
                  <tbody>
                    {questions.map((q, idx) => {
                      const rawVal = answers[String(q.id)] || "";
                      const hasVal = rawVal.trim().length > 0;
                      const preview =
                        q.question_type === "mcq"
                          ? `Option ${rawVal}`
                          : rawVal.length > 48
                          ? `${rawVal.slice(0, 48)}...`
                          : rawVal;
                      return (
                        <tr key={q.id}>
                          <td>
                            <strong>Q{idx + 1}</strong>
                          </td>
                          <td>
                            <span className="badge badge-blue">
                              {(q.question_type || "mcq").toUpperCase()}
                            </span>
                          </td>
                          <td style={{ maxWidth: 300 }}>{q.question_text}</td>
                          <td>
                            {hasVal ? (
                              <span className="badge badge-green">
                                {preview}
                              </span>
                            ) : (
                              <span className="badge badge-amber">
                                Unanswered
                              </span>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setCurrentIndex(idx);
                                setReviewOpen(false);
                              }}
                            >
                              Go to Q{idx + 1}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setReviewOpen(false)}
              >
                Continue Editing
              </button>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => {
                  setReviewOpen(false);
                  setConfirmOpen(true);
                }}
              >
                Proceed to Submit
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Final Submission"
        message={`You have answered ${answeredCount} out of ${questions.length} questions (${unansweredCount} unanswered). Once submitted, you cannot change your answers or retake this examination.`}
        confirmLabel="Submit Final Answers"
        confirmVariant="btn-success"
        loading={submitting}
        onConfirm={() => executeSubmission(false)}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
