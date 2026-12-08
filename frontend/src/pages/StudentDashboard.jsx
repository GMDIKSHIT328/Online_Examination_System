import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import DashboardLayout from "../components/DashboardLayout";
import {
  DashboardIcon,
  ExamIcon,
  ResultsIcon,
} from "../components/Icons";
import ResultDetailModal, { formatDateTime } from "../components/ResultDetailModal";
import { api } from "../services/api";

const NAV_ITEMS = [
  { id: "home", label: "Dashboard Home", icon: <DashboardIcon /> },
  { id: "exams", label: "Available Examinations", icon: <ExamIcon /> },
  { id: "results", label: "My Results", icon: <ResultsIcon /> },
];

export default function StudentDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("home");
  const [exams, setExams] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [detailResult, setDetailResult] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [examData, resData] = await Promise.all([
        api.getExams(),
        api.getStudentResults(),
      ]);
      setExams(examData);
      setResults(resData);
    } catch (err) {
      setError(err.message || "Failed to load student dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openResultDetail = async (submissionId) => {
    setDetailLoading(true);
    setDetailResult(null);
    try {
      const detail = await api.getStudentResultDetail(submissionId);
      setDetailResult(detail);
    } catch (err) {
      setError(err.message || "Unable to load result breakdown.");
    } finally {
      setDetailLoading(false);
    }
  };

  const availableExams = exams.filter(
    (ex) => ex.student_attempt_status !== "submitted"
  );
  const passedCount = results.filter((r) => r.pass_fail_status === "Pass").length;

  const renderExamStatusBadge = (exam) => {
    if (exam.student_attempt_status === "submitted") {
      return <span className="badge badge-green">Completed</span>;
    }
    if (exam.student_attempt_status === "in_progress") {
      return <span className="badge badge-amber">In Progress</span>;
    }
    return <span className="badge badge-blue">Available</span>;
  };

  const renderExamCard = (exam) => {
    const isCompleted = exam.student_attempt_status === "submitted";
    const isInProgress = exam.student_attempt_status === "in_progress";
    return (
      <div key={exam.id} className="exam-card">
        <div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 10,
              marginBottom: 8,
            }}
          >
            <h3 style={{ fontSize: "1.08rem", fontWeight: 700 }}>
              {exam.exam_name}
            </h3>
            {renderExamStatusBadge(exam)}
          </div>
          <p
            style={{
              fontSize: "0.88rem",
              color: "var(--text-secondary)",
              marginBottom: 14,
            }}
          >
            {exam.description || "Online multiple-choice examination."}
          </p>

          <div className="exam-card-meta">
            <div>
              <span>Duration</span>
              <strong>{exam.duration_minutes} Minutes</strong>
            </div>
            <div>
              <span>Total Questions</span>
              <strong>{exam.total_questions} MCQs</strong>
            </div>
            <div>
              <span>Maximum Marks</span>
              <strong>{exam.total_marks}</strong>
            </div>
            <div>
              <span>Passing Criteria</span>
              <strong>{exam.passing_percentage}%</strong>
            </div>
          </div>

          <div
            style={{
              marginTop: 10,
              fontSize: "0.78rem",
              color: "var(--text-muted)",
            }}
          >
            Negative Marking:{" "}
            {exam.negative_marking_enabled
              ? `-${exam.negative_marking_deduction} marks per incorrect answer`
              : "None (0 marks deducted)"}
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          {isCompleted ? (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: "100%" }}
              onClick={() => openResultDetail(exam.student_submission_id)}
            >
              View Evaluation Result
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              disabled={exam.total_questions === 0}
              onClick={() => navigate(`/student/exam/${exam.id}`)}
            >
              {isInProgress ? "Resume Examination" : "Start Examination"}
            </button>
          )}
        </div>
      </div>
    );
  };

  const activeTitle =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label || "Student Dashboard";

  return (
    <DashboardLayout
      roleLabel="Student"
      userName={user?.name || "Student"}
      userSubtext={user?.student_id ? `ID: ${user.student_id}` : user?.email}
      navItems={NAV_ITEMS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pageTitle={activeTitle}
      onLogout={onLogout}
    >
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
          <span>Loading your examination portal...</span>
        </div>
      ) : (
        <>
          {activeTab === "home" && (
            <>
              <div
                className="card"
                style={{
                  background:
                    "linear-gradient(120deg, #0f172a 0%, #1e3a8a 65%, #2563eb 100%)",
                  color: "#fff",
                  border: "none",
                }}
              >
                <div
                  className="card-body"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 16,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: "0.78rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                        color: "#93c5fd",
                        fontWeight: 700,
                      }}
                    >
                      Welcome Back
                    </div>
                    <h2 style={{ fontSize: "1.45rem", marginTop: 4 }}>
                      {user?.name}
                    </h2>
                    <div style={{ fontSize: "0.9rem", color: "#dbeafe" }}>
                      Student ID: <strong>{user?.student_id}</strong> •{" "}
                      {user?.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setActiveTab("exams")}
                  >
                    Browse Available Exams
                  </button>
                </div>
              </div>

              <div
                className="stats-grid"
                style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
              >
                <div className="stat-card">
                  <div>
                    <div className="stat-label">Available Exams</div>
                    <div className="stat-value">{availableExams.length}</div>
                    <div className="stat-sub">Ready to attempt</div>
                  </div>
                  <div className="stat-icon">
                    <ExamIcon />
                  </div>
                </div>

                <div className="stat-card">
                  <div>
                    <div className="stat-label">Attempted Exams</div>
                    <div className="stat-value">{results.length}</div>
                    <div className="stat-sub">Completed submissions</div>
                  </div>
                  <div className="stat-icon">
                    <ResultsIcon />
                  </div>
                </div>

                <div className="stat-card">
                  <div>
                    <div className="stat-label">Exams Passed</div>
                    <div className="stat-value">{passedCount}</div>
                    <div className="stat-sub">
                      Out of {results.length} attempted
                    </div>
                  </div>
                  <div className="stat-icon">
                    <DashboardIcon />
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: 24 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 14,
                  }}
                >
                  <h2 style={{ fontSize: "1.1rem", fontWeight: 700 }}>
                    Upcoming & Active Examinations
                  </h2>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setActiveTab("exams")}
                  >
                    See All ({exams.length})
                  </button>
                </div>

                {availableExams.length === 0 ? (
                  <div className="card">
                    <div className="empty-state">
                      You have no pending examinations right now. Check "My Results" for completed tests.
                    </div>
                  </div>
                ) : (
                  <div className="exam-cards-grid">
                    {availableExams.slice(0, 3).map(renderExamCard)}
                  </div>
                )}
              </div>

              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">Recent Results</h2>
                  {results.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setActiveTab("results")}
                    >
                      All Results
                    </button>
                  )}
                </div>
                {results.length === 0 ? (
                  <div className="empty-state">
                    You have not completed any examinations yet.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Examination</th>
                          <th>Marks Obtained</th>
                          <th>Max Marks</th>
                          <th>Percentage</th>
                          <th>Status</th>
                          <th>Submitted At</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.slice(0, 5).map((r) => (
                          <tr key={r.submission_id}>
                            <td>
                              <strong>{r.exam_name}</strong>
                            </td>
                            <td>{r.marks_obtained}</td>
                            <td>{r.total_marks}</td>
                            <td>{r.percentage}%</td>
                            <td>
                              <span
                                className={`badge ${
                                  r.pass_fail_status === "Pass"
                                    ? "badge-green"
                                    : "badge-red"
                                }`}
                              >
                                {r.pass_fail_status}
                              </span>
                            </td>
                            <td style={{ fontSize: "0.8rem" }}>
                              {formatDateTime(r.submission_time)}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openResultDetail(r.submission_id)}
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "exams" && (
            <>
              {exams.length === 0 ? (
                <div className="card">
                  <div className="empty-state">
                    No published examinations are currently available.
                  </div>
                </div>
              ) : (
                <div className="exam-cards-grid">
                  {exams.map(renderExamCard)}
                </div>
              )}
            </>
          )}

          {activeTab === "results" && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  My Examination Results ({results.length})
                </h2>
              </div>

              {results.length === 0 ? (
                <div className="empty-state">
                  No results available yet. Start an examination to receive an automated evaluation.
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Examination</th>
                        <th>Correct</th>
                        <th>Incorrect</th>
                        <th>Unanswered</th>
                        <th>Marks Obtained</th>
                        <th>Maximum Marks</th>
                        <th>Percentage</th>
                        <th>Status</th>
                        <th>Submitted At</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.map((r) => (
                        <tr key={r.submission_id}>
                          <td>
                            <strong>{r.exam_name}</strong>
                          </td>
                          <td style={{ color: "var(--success)", fontWeight: 600 }}>
                            {r.correct_answers}
                          </td>
                          <td style={{ color: "var(--danger)", fontWeight: 600 }}>
                            {r.incorrect_answers}
                          </td>
                          <td>{r.unanswered_questions}</td>
                          <td>
                            <strong>{r.marks_obtained}</strong>
                          </td>
                          <td>{r.total_marks}</td>
                          <td>{r.percentage}%</td>
                          <td>
                            <span
                              className={`badge ${
                                r.pass_fail_status === "Pass"
                                  ? "badge-green"
                                  : "badge-red"
                              }`}
                            >
                              {r.pass_fail_status}
                            </span>
                          </td>
                          <td style={{ fontSize: "0.8rem" }}>
                            {formatDateTime(r.submission_time)}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openResultDetail(r.submission_id)}
                            >
                              View Result
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <ResultDetailModal
        result={detailResult}
        loading={detailLoading}
        onClose={() => {
          setDetailResult(null);
          setDetailLoading(false);
        }}
      />
    </DashboardLayout>
  );
}
