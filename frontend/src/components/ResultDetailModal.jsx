import React, { useEffect, useState } from "react";
import { api } from "../services/api";

export function formatDateTime(isoString) {
  if (!isoString) return "-";
  const d = new Date(isoString.endsWith("Z") ? isoString : `${isoString}Z`);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString();
}

export default function ResultDetailModal({
  result,
  loading,
  isAdmin = false,
  onGraded,
  onClose,
}) {
  const [localResult, setLocalResult] = useState(result);
  const [gradeInputs, setGradeInputs] = useState({});
  const [savingGrades, setSavingGrades] = useState(false);
  const [gradeError, setGradeError] = useState("");
  const [gradeSuccess, setGradeSuccess] = useState("");

  useEffect(() => {
    setLocalResult(result);
    setGradeError("");
    setGradeSuccess("");
    if (result?.question_breakdown) {
      const initial = {};
      for (const q of result.question_breakdown) {
        if (q.question_type !== "mcq") {
          initial[q.question_id] = {
            marks_awarded: String(Math.max(0, q.marks_awarded ?? 0)),
            feedback: q.feedback || "",
          };
        }
      }
      setGradeInputs(initial);
    }
  }, [result]);

  if (!localResult && !loading) return null;

  const subjectiveQuestions =
    localResult?.question_breakdown?.filter(
      (q) => q.question_type !== "mcq"
    ) || [];

  const handleGradeChange = (questionId, field, value) => {
    setGradeInputs((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || { marks_awarded: "0", feedback: "" }),
        [field]: value,
      },
    }));
  };

  const handleSaveManualGrades = async () => {
    if (!localResult || subjectiveQuestions.length === 0) return;
    setGradeError("");
    setGradeSuccess("");
    setSavingGrades(true);
    try {
      const grades = subjectiveQuestions.map((q) => ({
        question_id: q.question_id,
        marks_awarded: Number(gradeInputs[q.question_id]?.marks_awarded ?? 0),
        feedback: gradeInputs[q.question_id]?.feedback || null,
      }));
      const updated = await api.gradeAdminResult(
        localResult.submission_id,
        grades
      );
      setLocalResult(updated);
      setGradeSuccess("Manual grades saved and overall result updated.");
      if (onGraded) onGraded(updated);
    } catch (err) {
      setGradeError(err.message || "Failed to save manual grades.");
    } finally {
      setSavingGrades(false);
    }
  };

  const outcomeBadgeClass = (outcome) => {
    if (outcome === "correct") return "badge-green";
    if (outcome === "partial") return "badge-blue";
    if (outcome === "pending_review") return "badge-amber";
    if (outcome === "incorrect") return "badge-red";
    return "badge-slate";
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-box modal-box-lg">
        <div className="modal-header">
          <h3>
            {loading
              ? "Loading Examination Result..."
              : `Result Details — ${localResult.exam_name}`}
          </h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div className="modal-body">
          {loading ? (
            <div className="loading-box">
              <div className="spinner" />
              <span>Fetching evaluation breakdown...</span>
            </div>
          ) : (
            <>
              {gradeError && <div className="alert alert-error">{gradeError}</div>}
              {gradeSuccess && (
                <div className="alert alert-success">{gradeSuccess}</div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  padding: 16,
                  borderRadius: "var(--radius-md)",
                  background: "var(--bg-subtle)",
                  border: "1px solid var(--border)",
                  marginBottom: 18,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>
                    {localResult.student_name} ({localResult.student_id})
                  </div>
                  <div
                    style={{
                      fontSize: "0.84rem",
                      color: "var(--text-secondary)",
                      marginTop: 2,
                    }}
                  >
                    Submitted: {formatDateTime(localResult.submission_time)}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span
                    className={`badge ${
                      localResult.grading_status === "pending_review"
                        ? "badge-amber"
                        : "badge-blue"
                    }`}
                    style={{ fontSize: "0.82rem", padding: "5px 12px" }}
                  >
                    {localResult.grading_status === "pending_review"
                      ? "Pending Manual Review"
                      : "Evaluated"}
                  </span>
                  <span
                    className={`badge ${
                      localResult.pass_fail_status === "Pass"
                        ? "badge-green"
                        : "badge-red"
                    }`}
                    style={{ fontSize: "0.9rem", padding: "5px 14px" }}
                  >
                    {localResult.pass_fail_status} ({localResult.percentage}%)
                  </span>
                </div>
              </div>

              <div
                className="stats-grid"
                style={{
                  gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                  marginBottom: 20,
                }}
              >
                <div className="stat-card" style={{ padding: 14 }}>
                  <div>
                    <div className="stat-label">Score</div>
                    <div className="stat-value" style={{ fontSize: "1.35rem" }}>
                      {localResult.marks_obtained} / {localResult.total_marks}
                    </div>
                  </div>
                </div>
                <div className="stat-card" style={{ padding: 14 }}>
                  <div>
                    <div className="stat-label">Correct</div>
                    <div
                      className="stat-value"
                      style={{ fontSize: "1.35rem", color: "var(--success)" }}
                    >
                      {localResult.correct_answers}
                    </div>
                  </div>
                </div>
                <div className="stat-card" style={{ padding: 14 }}>
                  <div>
                    <div className="stat-label">Incorrect</div>
                    <div
                      className="stat-value"
                      style={{ fontSize: "1.35rem", color: "var(--danger)" }}
                    >
                      {localResult.incorrect_answers}
                    </div>
                  </div>
                </div>
                <div className="stat-card" style={{ padding: 14 }}>
                  <div>
                    <div className="stat-label">Unanswered</div>
                    <div
                      className="stat-value"
                      style={{ fontSize: "1.35rem", color: "var(--text-muted)" }}
                    >
                      {localResult.unanswered_questions}
                    </div>
                  </div>
                </div>
              </div>

              <div
                style={{
                  fontSize: "0.84rem",
                  color: "var(--text-secondary)",
                  marginBottom: 14,
                }}
              >
                Passing Threshold: <strong>{localResult.passing_percentage}%</strong>
                {" • "}
                MCQ Negative Marking:{" "}
                <strong>
                  {localResult.negative_marking_enabled
                    ? `Enabled (-${localResult.negative_marking_deduction} per wrong MCQ)`
                    : "Disabled"}
                </strong>
              </div>

              {Array.isArray(localResult.question_breakdown) &&
                localResult.question_breakdown.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <h4 style={{ fontSize: "0.95rem", fontWeight: 700 }}>
                      Question-by-Question Summary
                    </h4>
                    {localResult.question_breakdown.map((q, idx) => {
                      const qType = q.question_type || "mcq";
                      return (
                        <div
                          key={q.question_id}
                          style={{
                            border: "1px solid var(--border)",
                            borderRadius: "var(--radius-sm)",
                            padding: 14,
                            background: "#fff",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "flex-start",
                              gap: 10,
                              marginBottom: 8,
                            }}
                          >
                            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                              <span className="badge badge-blue">
                                {qType.toUpperCase()}
                              </span>
                              <strong style={{ fontSize: "0.92rem" }}>
                                Q{idx + 1}. {q.question_text}
                              </strong>
                            </div>
                            <span className={`badge ${outcomeBadgeClass(q.outcome)}`}>
                              {q.outcome.replace("_", " ").toUpperCase()} (
                              {q.marks_awarded >= 0 ? "+" : ""}
                              {q.marks_awarded} / {q.marks})
                            </span>
                          </div>

                          {qType === "mcq" ? (
                            <div
                              style={{
                                fontSize: "0.83rem",
                                color: "var(--text-secondary)",
                                display: "flex",
                                gap: 16,
                                flexWrap: "wrap",
                              }}
                            >
                              <span>
                                Your Answer:{" "}
                                <strong>{q.selected_answer || "Not answered"}</strong>
                              </span>
                              {q.correct_answer && (
                                <span>
                                  Correct Answer: <strong>{q.correct_answer}</strong>
                                </span>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                              <div
                                style={{
                                  background: "var(--bg-subtle)",
                                  border: "1px solid var(--border)",
                                  borderRadius: "var(--radius-sm)",
                                  padding: 10,
                                  fontSize: "0.86rem",
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: "0.75rem",
                                    fontWeight: 700,
                                    color: "var(--text-muted)",
                                    marginBottom: 4,
                                  }}
                                >
                                  STUDENT RESPONSE
                                </div>
                                {q.selected_answer || (
                                  <em style={{ color: "var(--text-muted)" }}>
                                    No response submitted.
                                  </em>
                                )}
                              </div>

                              {isAdmin && q.expected_answer && (
                                <div
                                  style={{
                                    fontSize: "0.82rem",
                                    color: "var(--text-secondary)",
                                  }}
                                >
                                  <strong>Expected Answer / Rubric:</strong>{" "}
                                  {q.expected_answer}
                                </div>
                              )}

                              {!isAdmin && q.feedback && (
                                <div
                                  style={{
                                    fontSize: "0.83rem",
                                    color: "var(--primary-hover)",
                                  }}
                                >
                                  <strong>Instructor Feedback:</strong> {q.feedback}
                                </div>
                              )}

                              {isAdmin && (
                                <div
                                  className="form-row"
                                  style={{
                                    marginTop: 4,
                                    paddingTop: 8,
                                    borderTop: "1px dashed var(--border)",
                                  }}
                                >
                                  <div>
                                    <label className="form-label">
                                      Awarded Marks (Max {q.marks})
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      max={q.marks}
                                      step="0.25"
                                      className="form-input"
                                      value={
                                        gradeInputs[q.question_id]
                                          ?.marks_awarded ?? "0"
                                      }
                                      onChange={(e) =>
                                        handleGradeChange(
                                          q.question_id,
                                          "marks_awarded",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>
                                  <div>
                                    <label className="form-label">
                                      Feedback (Optional)
                                    </label>
                                    <input
                                      type="text"
                                      className="form-input"
                                      placeholder="Comment for student..."
                                      value={
                                        gradeInputs[q.question_id]?.feedback ??
                                        ""
                                      }
                                      onChange={(e) =>
                                        handleGradeChange(
                                          q.question_id,
                                          "feedback",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
            </>
          )}
        </div>

        <div className="modal-footer">
          {isAdmin && subjectiveQuestions.length > 0 && !loading && (
            <button
              type="button"
              className="btn btn-success"
              disabled={savingGrades}
              onClick={handleSaveManualGrades}
            >
              {savingGrades ? "Saving Grades..." : "Save & Finalize Grade"}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
