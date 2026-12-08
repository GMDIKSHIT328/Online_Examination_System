import React, { useEffect, useState } from "react";
import { DownloadIcon } from "./Icons";
import ResultDetailModal, { formatDateTime } from "./ResultDetailModal";
import { api } from "../services/api";

export default function AdminResultsPanel({ exams, onNotify }) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [examFilter, setExamFilter] = useState("");
  const [gradingFilter, setGradingFilter] = useState("");
  const [sortBy, setSortBy] = useState("submission_time");
  const [sortOrder, setSortOrder] = useState("desc");
  const [exporting, setExporting] = useState(false);

  const [detailResult, setDetailResult] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchResults = async () => {
    setLoading(true);
    try {
      const data = await api.getAdminResults({
        search: search.trim() || undefined,
        exam_id: examFilter || undefined,
        grading_status: gradingFilter || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
      });
      setResults(data);
    } catch (err) {
      onNotify("error", err.message || "Failed to load results.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchResults, 200);
    return () => clearTimeout(timer);
  }, [search, examFilter, gradingFilter, sortBy, sortOrder]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await api.exportResultsCsv({
        search: search.trim() || undefined,
        exam_id: examFilter || undefined,
        grading_status: gradingFilter || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
      });
      onNotify("success", "Results exported as CSV.");
    } catch (err) {
      onNotify("error", err.message || "Failed to export CSV.");
    } finally {
      setExporting(false);
    }
  };

  const openDetail = async (submissionId) => {
    setDetailLoading(true);
    setDetailResult(null);
    try {
      const detail = await api.getAdminResultDetail(submissionId);
      setDetailResult(detail);
    } catch (err) {
      onNotify("error", err.message || "Unable to fetch detailed result.");
    } finally {
      setDetailLoading(false);
    }
  };

  // Examination-wise performance aggregation
  const examStatsMap = {};
  for (const r of results) {
    if (!examStatsMap[r.exam_id]) {
      examStatsMap[r.exam_id] = {
        exam_id: r.exam_id,
        exam_name: r.exam_name,
        attempts: 0,
        passed: 0,
        totalPct: 0,
        highestMarks: r.marks_obtained,
        maxMarks: r.total_marks,
      };
    }
    const entry = examStatsMap[r.exam_id];
    entry.attempts += 1;
    if (r.pass_fail_status === "Pass") entry.passed += 1;
    entry.totalPct += r.percentage;
    if (r.marks_obtained > entry.highestMarks) {
      entry.highestMarks = r.marks_obtained;
    }
  }
  const examWiseStats = Object.values(examStatsMap);

  return (
    <>
      <div className="toolbar">
        <div className="toolbar-filters">
          <input
            type="text"
            className="form-input"
            placeholder="Search student name or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 210 }}
          />
          <select
            className="form-select"
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
          >
            <option value="">All Examinations</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.exam_name}
              </option>
            ))}
          </select>
          <select
            className="form-select"
            value={gradingFilter}
            onChange={(e) => setGradingFilter(e.target.value)}
          >
            <option value="">All Grading States</option>
            <option value="pending_review">Pending Manual Review</option>
            <option value="evaluated">Evaluated</option>
          </select>
          <select
            className="form-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="submission_time">Sort by Submission Date</option>
            <option value="marks">Sort by Marks</option>
            <option value="percentage">Sort by Percentage</option>
            <option value="student_name">Sort by Student Name</option>
          </select>
          <select
            className="form-select"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            style={{ minWidth: 120 }}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleExportCsv}
          disabled={exporting || results.length === 0}
        >
          <DownloadIcon />
          <span>{exporting ? "Exporting..." : "Export CSV"}</span>
        </button>
      </div>

      {examWiseStats.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Examination-Wise Performance Summary</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Examination</th>
                  <th>Attempts</th>
                  <th>Pass Count</th>
                  <th>Pass Rate</th>
                  <th>Average Percentage</th>
                  <th>Highest Score</th>
                </tr>
              </thead>
              <tbody>
                {examWiseStats.map((st) => (
                  <tr key={st.exam_id}>
                    <td>
                      <strong>{st.exam_name}</strong>
                    </td>
                    <td>{st.attempts}</td>
                    <td>{st.passed}</td>
                    <td>
                      <span className="badge badge-blue">
                        {Math.round((st.passed / st.attempts) * 100)}%
                      </span>
                    </td>
                    <td>{(st.totalPct / st.attempts).toFixed(2)}%</td>
                    <td>
                      {st.highestMarks} / {st.maxMarks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Student Examination Results ({results.length})</h2>
        </div>

        {loading ? (
          <div className="loading-box">
            <div className="spinner" />
            <span>Loading evaluation results...</span>
          </div>
        ) : results.length === 0 ? (
          <div className="empty-state">
            No matching examination results found.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Student ID</th>
                  <th>Examination</th>
                  <th>Total Qs</th>
                  <th>Correct</th>
                  <th>Incorrect</th>
                  <th>Unanswered</th>
                  <th>Max Marks</th>
                  <th>Marks Obtained</th>
                  <th>Percentage</th>
                  <th>Status</th>
                  <th>Grading</th>
                  <th>Submitted At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.submission_id}>
                    <td>
                      <strong>{r.student_name}</strong>
                    </td>
                    <td>{r.student_id}</td>
                    <td>{r.exam_name}</td>
                    <td>{r.total_questions}</td>
                    <td style={{ color: "var(--success)", fontWeight: 600 }}>
                      {r.correct_answers}
                    </td>
                    <td style={{ color: "var(--danger)", fontWeight: 600 }}>
                      {r.incorrect_answers}
                    </td>
                    <td>{r.unanswered_questions}</td>
                    <td>{r.total_marks}</td>
                    <td>
                      <strong>{r.marks_obtained}</strong>
                    </td>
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
                    <td>
                      <span
                        className={`badge ${
                          r.grading_status === "pending_review"
                            ? "badge-amber"
                            : "badge-blue"
                        }`}
                      >
                        {r.grading_status === "pending_review"
                          ? "Pending Review"
                          : "Evaluated"}
                      </span>
                    </td>
                    <td style={{ whiteSpace: "nowrap", fontSize: "0.8rem" }}>
                      {formatDateTime(r.submission_time)}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openDetail(r.submission_id)}
                      >
                        {r.grading_status === "pending_review" ? "Grade" : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ResultDetailModal
        result={detailResult}
        loading={detailLoading}
        isAdmin={true}
        onGraded={fetchResults}
        onClose={() => {
          setDetailResult(null);
          setDetailLoading(false);
        }}
      />
    </>
  );
}
