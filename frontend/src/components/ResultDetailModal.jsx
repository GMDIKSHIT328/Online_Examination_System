import React from "react";

export function formatDateTime(isoString) {
  if (!isoString) return "-";
  const d = new Date(isoString.endsWith("Z") ? isoString : `${isoString}Z`);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString();
}

export default function ResultDetailModal({ result, loading, onClose }) {
  if (!result && !loading) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-box modal-box-lg">
        <div className="modal-header">
          <h3>
            {loading
              ? "Loading Examination Result..."
              : `Result Details — ${result.exam_name}`}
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
                    {result.student_name} ({result.student_id})
                  </div>
                  <div
                    style={{
                      fontSize: "0.84rem",
                      color: "var(--text-secondary)",
                      marginTop: 2,
                    }}
                  >
                    Submitted: {formatDateTime(result.submission_time)}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    className={`badge ${
                      result.pass_fail_status === "Pass"
                        ? "badge-green"
                        : "badge-red"
                    }`}
                    style={{ fontSize: "0.9rem", padding: "5px 14px" }}
                  >
                    {result.pass_fail_status} ({result.percentage}%)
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
                      {result.marks_obtained} / {result.total_marks}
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
                      {result.correct_answers}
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
                      {result.incorrect_answers}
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
                      {result.unanswered_questions}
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
                Passing Threshold: <strong>{result.passing_percentage}%</strong>
                {" • "}
                Negative Marking:{" "}
                <strong>
                  {result.negative_marking_enabled
                    ? `Enabled (-${result.negative_marking_deduction} per wrong answer)`
                    : "Disabled"}
                </strong>
              </div>

              {Array.isArray(result.question_breakdown) &&
                result.question_breakdown.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <h4 style={{ fontSize: "0.95rem", fontWeight: 700 }}>
                      Question-by-Question Summary
                    </h4>
                    {result.question_breakdown.map((q, idx) => {
                      const badgeCls =
                        q.outcome === "correct"
                          ? "badge-green"
                          : q.outcome === "incorrect"
                          ? "badge-red"
                          : "badge-slate";
                      return (
                        <div
                          key={q.question_id}
                          style={{
                            border: "1px solid var(--border)",
                            borderRadius: "var(--radius-sm)",
                            padding: 12,
                            background: "#fff",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "flex-start",
                              gap: 10,
                              marginBottom: 6,
                            }}
                          >
                            <strong style={{ fontSize: "0.9rem" }}>
                              Q{idx + 1}. {q.question_text}
                            </strong>
                            <span className={`badge ${badgeCls}`}>
                              {q.outcome.toUpperCase()} ({q.marks_awarded >= 0 ? "+" : ""}
                              {q.marks_awarded})
                            </span>
                          </div>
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
                            <span>Max Marks: {q.marks}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
            </>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
