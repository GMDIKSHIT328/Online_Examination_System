import React, { useEffect, useState } from "react";
import AdminExamPanel from "../components/AdminExamPanel";
import AdminQuestionPanel from "../components/AdminQuestionPanel";
import AdminResultsPanel from "../components/AdminResultsPanel";
import AdminStudentsPanel from "../components/AdminStudentsPanel";
import DashboardLayout from "../components/DashboardLayout";
import {
  DashboardIcon,
  ExamIcon,
  QuestionIcon,
  ResultsIcon,
  StudentsIcon,
} from "../components/Icons";
import ResultDetailModal, { formatDateTime } from "../components/ResultDetailModal";
import { api } from "../services/api";

const NAV_ITEMS = [
  { id: "overview", label: "Dashboard Overview", icon: <DashboardIcon /> },
  { id: "questions", label: "Question Management", icon: <QuestionIcon /> },
  { id: "exams", label: "Examination Management", icon: <ExamIcon /> },
  { id: "results", label: "Performance & Results", icon: <ResultsIcon /> },
  { id: "students", label: "Registered Students", icon: <StudentsIcon /> },
];

export default function AdminDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [notice, setNotice] = useState(null);

  const [detailResult, setDetailResult] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const notify = (type, text) => {
    setNotice({ type, text });
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dashData, qData, exData, stuData] = await Promise.all([
        api.getAdminDashboard(),
        api.getQuestions(),
        api.getExams(),
        api.getAdminStudents(),
      ]);
      setOverview(dashData);
      setQuestions(qData);
      setExams(exData);
      setStudents(stuData);
    } catch (err) {
      notify("error", err.message || "Failed to load admin dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openActivityDetail = async (submissionId) => {
    setDetailLoading(true);
    setDetailResult(null);
    try {
      const detail = await api.getAdminResultDetail(submissionId);
      setDetailResult(detail);
    } catch (err) {
      notify("error", err.message || "Unable to fetch result details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const activeTitle =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label || "Admin Dashboard";

  return (
    <DashboardLayout
      roleLabel="Administrator"
      userName={user?.name || "System Administrator"}
      userSubtext={user?.username ? `@${user.username}` : user?.email}
      navItems={NAV_ITEMS}
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setNotice(null);
        setActiveTab(tab);
      }}
      pageTitle={activeTitle}
      onLogout={onLogout}
    >
      {notice && (
        <div
          className={`alert ${
            notice.type === "error" ? "alert-error" : "alert-success"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {loading && !overview ? (
        <div className="loading-box">
          <div className="spinner" />
          <span>Loading administrator workspace...</span>
        </div>
      ) : (
        <>
          {activeTab === "overview" && overview && (
            <>
              <div className="stats-grid">
                <div className="stat-card">
                  <div>
                    <div className="stat-label">Registered Students</div>
                    <div className="stat-value">{overview.total_students}</div>
                    <div className="stat-sub">Active student accounts</div>
                  </div>
                  <div className="stat-icon">
                    <StudentsIcon />
                  </div>
                </div>

                <div className="stat-card">
                  <div>
                    <div className="stat-label">Total Examinations</div>
                    <div className="stat-value">{overview.total_exams}</div>
                    <div className="stat-sub">
                      {overview.published_exams} published
                    </div>
                  </div>
                  <div className="stat-icon">
                    <ExamIcon />
                  </div>
                </div>

                <div className="stat-card">
                  <div>
                    <div className="stat-label">Question Bank</div>
                    <div className="stat-value">{overview.total_questions}</div>
                    <div className="stat-sub">Available MCQs</div>
                  </div>
                  <div className="stat-icon">
                    <QuestionIcon />
                  </div>
                </div>

                <div className="stat-card">
                  <div>
                    <div className="stat-label">Exam Attempts</div>
                    <div className="stat-value">{overview.total_attempts}</div>
                    <div className="stat-sub">Evaluated submissions</div>
                  </div>
                  <div className="stat-icon">
                    <ResultsIcon />
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">Recent Examination Activity</h2>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setActiveTab("results")}
                  >
                    View All Results
                  </button>
                </div>

                {overview.recent_activity.length === 0 ? (
                  <div className="empty-state">
                    No examination submissions recorded yet.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Student ID</th>
                          <th>Examination</th>
                          <th>Score</th>
                          <th>Percentage</th>
                          <th>Status</th>
                          <th>Submitted At</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.recent_activity.map((item) => (
                          <tr key={item.submission_id}>
                            <td>
                              <strong>{item.student_name}</strong>
                            </td>
                            <td>{item.student_id}</td>
                            <td>{item.exam_name}</td>
                            <td>
                              {item.marks_obtained} / {item.total_marks}
                            </td>
                            <td>{item.percentage}%</td>
                            <td>
                              <span
                                className={`badge ${
                                  item.pass_fail_status === "Pass"
                                    ? "badge-green"
                                    : "badge-red"
                                }`}
                              >
                                {item.pass_fail_status}
                              </span>
                            </td>
                            <td style={{ fontSize: "0.82rem" }}>
                              {formatDateTime(item.submission_time)}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() =>
                                  openActivityDetail(item.submission_id)
                                }
                              >
                                Inspect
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

          {activeTab === "questions" && (
            <AdminQuestionPanel
              questions={questions}
              exams={exams}
              onRefresh={loadAll}
              onNotify={notify}
            />
          )}

          {activeTab === "exams" && (
            <AdminExamPanel
              exams={exams}
              questions={questions}
              onRefresh={loadAll}
              onNotify={notify}
            />
          )}

          {activeTab === "results" && (
            <AdminResultsPanel exams={exams} onNotify={notify} />
          )}

          {activeTab === "students" && (
            <AdminStudentsPanel students={students} onNotify={notify} />
          )}
        </>
      )}

      <ResultDetailModal
        result={detailResult}
        loading={detailLoading}
        isAdmin={true}
        onGraded={loadAll}
        onClose={() => {
          setDetailResult(null);
          setDetailLoading(false);
        }}
      />
    </DashboardLayout>
  );
}
