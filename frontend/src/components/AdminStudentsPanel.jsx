import React, { useState } from "react";
import { formatDateTime } from "./ResultDetailModal";
import { api } from "../services/api";

export default function AdminStudentsPanel({ students, onNotify }) {
  const [search, setSearch] = useState("");
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const filtered = students.filter((s) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      s.name.toLowerCase().includes(term) ||
      s.student_id.toLowerCase().includes(term) ||
      s.email.toLowerCase().includes(term)
    );
  });

  const openStudentDetail = async (student) => {
    setLoadingDetail(true);
    setSelectedStudent(null);
    try {
      const detail = await api.getAdminStudentDetail(student.id);
      setSelectedStudent(detail);
    } catch (err) {
      onNotify("error", err.message || "Unable to load student history.");
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <>
      <div className="toolbar">
        <div className="toolbar-filters">
          <input
            type="text"
            className="form-input"
            placeholder="Search by name, Student ID, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 280 }}
          />
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Registered Students ({filtered.length})</h2>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">No registered students match your search.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Student ID</th>
                  <th>Email Address</th>
                  <th>Registered On</th>
                  <th>Exams Attempted</th>
                  <th>Average Score</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.name}</strong>
                    </td>
                    <td>
                      <span className="badge badge-blue">{s.student_id}</span>
                    </td>
                    <td>{s.email}</td>
                    <td style={{ fontSize: "0.82rem" }}>
                      {formatDateTime(s.created_at)}
                    </td>
                    <td>{s.exams_attempted}</td>
                    <td>
                      {s.average_percentage !== null
                        ? `${s.average_percentage}%`
                        : "—"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openStudentDetail(s)}
                      >
                        View History
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(selectedStudent || loadingDetail) && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-box modal-box-lg">
            <div className="modal-header">
              <h3>
                {loadingDetail
                  ? "Loading Student Profile..."
                  : `${selectedStudent.name} (${selectedStudent.student_id})`}
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSelectedStudent(null);
                  setLoadingDetail(false);
                }}
              >
                Close
              </button>
            </div>
            <div className="modal-body">
              {loadingDetail ? (
                <div className="loading-box">
                  <div className="spinner" />
                  <span>Loading student records...</span>
                </div>
              ) : (
                <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 12,
                      padding: 14,
                      background: "var(--bg-subtle)",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      marginBottom: 16,
                    }}
                  >
                    <div>
                      <div>
                        <strong>Email:</strong> {selectedStudent.email}
                      </div>
                      <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                        Registered: {formatDateTime(selectedStudent.created_at)}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div>
                        <strong>Attempted:</strong> {selectedStudent.exams_attempted}
                      </div>
                      <div>
                        <strong>Average:</strong>{" "}
                        {selectedStudent.average_percentage !== null
                          ? `${selectedStudent.average_percentage}%`
                          : "N/A"}
                      </div>
                    </div>
                  </div>

                  {selectedStudent.results.length === 0 ? (
                    <div className="empty-state">
                      This student has not submitted any examinations yet.
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Examination</th>
                            <th>Marks</th>
                            <th>Percentage</th>
                            <th>Status</th>
                            <th>Submitted At</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedStudent.results.map((r) => (
                            <tr key={r.submission_id}>
                              <td>
                                <strong>{r.exam_name}</strong>
                              </td>
                              <td>
                                {r.marks_obtained} / {r.total_marks}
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
                              <td style={{ fontSize: "0.8rem" }}>
                                {formatDateTime(r.submission_time)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setSelectedStudent(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
