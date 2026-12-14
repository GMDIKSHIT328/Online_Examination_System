import React, { useRef, useState } from "react";
import ConfirmModal from "./ConfirmModal";
import { api } from "../services/api";

const EMPTY_EXAM = {
  exam_name: "",
  description: "",
  duration_minutes: 30,
  passing_percentage: 40,
  negative_marking_enabled: false,
  negative_marking_deduction: 0.25,
  is_published: false,
  question_ids: [],
};

export default function AdminExamPanel({
  exams,
  questions,
  onRefresh,
  onNotify,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [form, setForm] = useState(EMPTY_EXAM);
  const [questionSearch, setQuestionSearch] = useState("");
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const modalBodyRef = useRef(null);

  const selectedTotalMarks = form.question_ids.reduce((acc, qId) => {
    const q = questions.find((item) => item.id === qId);
    return acc + (q ? Number(q.marks) : 0);
  }, 0);

  const filteredQuestions = questions.filter((q) => {
    const term = questionSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      q.question_text.toLowerCase().includes(term) ||
      (q.question_type || "mcq").toLowerCase().includes(term) ||
      String(q.id).includes(term)
    );
  });

  const openCreate = () => {
    setEditingExam(null);
    setForm(EMPTY_EXAM);
    setQuestionSearch("");
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = async (exam) => {
    setFormError("");
    setQuestionSearch("");
    setModalOpen(true);
    setLoadingDetail(true);
    try {
      const detail = await api.getExamDetail(exam.id);
      setEditingExam(detail);
      setForm({
        exam_name: detail.exam_name,
        description: detail.description || "",
        duration_minutes: detail.duration_minutes,
        passing_percentage: detail.passing_percentage,
        negative_marking_enabled: detail.negative_marking_enabled,
        negative_marking_deduction: detail.negative_marking_deduction,
        is_published: detail.is_published,
        question_ids: (detail.questions || []).map((q) => q.id),
      });
    } catch (err) {
      setFormError(err.message || "Failed to load examination details.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const toggleQuestion = (qId) => {
    setForm((prev) => {
      const exists = prev.question_ids.includes(qId);
      return {
        ...prev,
        question_ids: exists
          ? prev.question_ids.filter((id) => id !== qId)
          : [...prev.question_ids, qId],
      };
    });
  };

  const selectAllFiltered = () => {
    setForm((prev) => {
      const merged = new Set(prev.question_ids);
      for (const q of filteredQuestions) merged.add(q.id);
      return { ...prev, question_ids: Array.from(merged) };
    });
  };

  const clearSelectedQuestions = () => {
    setForm((prev) => ({ ...prev, question_ids: [] }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      const payload = {
        exam_name: form.exam_name.trim(),
        description: form.description.trim(),
        duration_minutes: Number(form.duration_minutes),
        passing_percentage: Number(form.passing_percentage),
        negative_marking_enabled: Boolean(form.negative_marking_enabled),
        negative_marking_deduction: form.negative_marking_enabled
          ? Number(form.negative_marking_deduction || 0)
          : Number(form.negative_marking_deduction || 0.25),
        is_published: Boolean(form.is_published),
        question_ids: form.question_ids,
      };
      if (editingExam) {
        await api.updateExam(editingExam.id, payload);
        onNotify("success", "Examination updated successfully.");
      } else {
        await api.createExam(payload);
        onNotify("success", "Examination created successfully.");
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err.message || "Failed to save examination.");
      if (modalBodyRef.current) {
        modalBodyRef.current.scrollTop = 0;
      }
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (exam) => {
    try {
      await api.updateExam(exam.id, { is_published: !exam.is_published });
      onNotify(
        "success",
        `Examination "${exam.exam_name}" ${
          !exam.is_published ? "published" : "unpublished"
        }.`
      );
      await onRefresh();
    } catch (err) {
      onNotify("error", err.message || "Could not update publication status.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteExam(deleteTarget.id);
      onNotify("success", `Examination "${deleteTarget.exam_name}" deleted.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify("error", err.message || "Unable to delete examination.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="toolbar">
        <div style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
          Configure examinations, assign questions, and control publication status.
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          + Create Examination
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">All Examinations ({exams.length})</h2>
        </div>

        {exams.length === 0 ? (
          <div className="empty-state">
            No examinations created yet. Create questions first, then build an examination.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Examination</th>
                  <th>Duration</th>
                  <th>Questions</th>
                  <th>Total Marks</th>
                  <th>Pass %</th>
                  <th>Negative Marking</th>
                  <th>Attempts</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {exams.map((exam) => {
                  const hasAttempts = (exam.attempt_count || 0) > 0;
                  return (
                    <tr key={exam.id}>
                      <td style={{ minWidth: 200 }}>
                        <div style={{ fontWeight: 700 }}>{exam.exam_name}</div>
                        <div
                          style={{
                            fontSize: "0.78rem",
                            color: "var(--text-muted)",
                            maxWidth: 280,
                          }}
                        >
                          {exam.description || "No description"}
                        </div>
                      </td>
                      <td>{exam.duration_minutes} mins</td>
                      <td>{exam.total_questions}</td>
                      <td>
                        <strong>{exam.total_marks}</strong>
                      </td>
                      <td>{exam.passing_percentage}%</td>
                      <td>
                        {exam.negative_marking_enabled ? (
                          <span className="badge badge-amber">
                            -{exam.negative_marking_deduction} / wrong
                          </span>
                        ) : (
                          <span className="badge badge-slate">Disabled</span>
                        )}
                      </td>
                      <td>
                        <strong>{exam.attempt_count ?? 0}</strong>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            exam.is_published ? "badge-green" : "badge-slate"
                          }`}
                        >
                          {exam.is_published ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td>
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => togglePublish(exam)}
                          >
                            {exam.is_published ? "Unpublish" : "Publish"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEdit(exam)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm"
                            disabled={hasAttempts}
                            title={
                              hasAttempts
                                ? "Cannot delete examination with existing student attempts"
                                : "Delete examination"
                            }
                            onClick={() => setDeleteTarget(exam)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-box modal-box-lg">
            <div className="modal-header">
              <h3>
                {editingExam
                  ? `Edit Examination — ${editingExam.exam_name}`
                  : "Create New Examination"}
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModalOpen(false)}
              >
                Close
              </button>
            </div>

            {loadingDetail ? (
              <div className="loading-box">
                <div className="spinner" />
                <span>Loading examination setup...</span>
              </div>
            ) : (
              <form onSubmit={handleSave}>
                <div className="modal-body" ref={modalBodyRef}>
                  {formError && <div className="alert alert-error">{formError}</div>}

                  <div className="form-group">
                    <label className="form-label">Examination Name</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. UNIX Shell & Process Control Midterm"
                      value={form.exam_name}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, exam_name: e.target.value }))
                      }
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Description</label>
                    <textarea
                      className="form-textarea"
                      placeholder="Instructions or syllabus coverage..."
                      value={form.description}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, description: e.target.value }))
                      }
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Duration (Minutes)</label>
                      <input
                        type="number"
                        min="1"
                        max="600"
                        step="1"
                        className="form-input"
                        value={form.duration_minutes}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            duration_minutes: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Passing Percentage (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        className="form-input"
                        value={form.passing_percentage}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            passing_percentage: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                  </div>

                  <div
                    className="form-row"
                    style={{
                      background: "var(--bg-subtle)",
                      padding: 14,
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border)",
                      marginBottom: 16,
                    }}
                  >
                    <div>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={form.negative_marking_enabled}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              negative_marking_enabled: e.target.checked,
                            }))
                          }
                        />
                        <span>Enable Negative Marking</span>
                      </label>
                      <div
                        style={{
                          fontSize: "0.78rem",
                          color: "var(--text-muted)",
                          marginTop: 4,
                        }}
                      >
                        Disabled by default. Deducts marks for incorrect MCQs only.
                      </div>
                    </div>

                    <div>
                      <label className="form-label">
                        Negative Deduction per Wrong Answer
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max="50"
                        className="form-input"
                        disabled={!form.negative_marking_enabled}
                        value={form.negative_marking_deduction}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            negative_marking_deduction: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                        marginBottom: 8,
                      }}
                    >
                      <label className="form-label" style={{ marginBottom: 0 }}>
                        Select Questions ({form.question_ids.length} selected)
                      </label>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="badge badge-blue">
                          Total Marks: {selectedTotalMarks}
                        </span>
                        {questions.length > 0 && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={selectAllFiltered}
                            >
                              Select All
                            </button>
                            {form.question_ids.length > 0 && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={clearSelectedQuestions}
                              >
                                Clear
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {questions.length > 0 && (
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Filter questions by keyword, type, or ID..."
                        value={questionSearch}
                        onChange={(e) => setQuestionSearch(e.target.value)}
                        style={{ marginBottom: 8 }}
                      />
                    )}

                    {questions.length === 0 ? (
                      <div className="alert alert-info">
                        No questions in bank yet. Add questions in Question Management first.
                      </div>
                    ) : filteredQuestions.length === 0 ? (
                      <div className="alert alert-info">
                        No questions match "{questionSearch}".
                      </div>
                    ) : (
                      <div className="question-picker-list">
                        {filteredQuestions.map((q) => {
                          const checked = form.question_ids.includes(q.id);
                          return (
                            <label
                              key={q.id}
                              className={`question-picker-item ${
                                checked ? "selected" : ""
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleQuestion(q.id)}
                              />
                              <div style={{ flex: 1 }}>
                                <div>
                                  <strong>#{q.id}:</strong> {q.question_text}
                                </div>
                                <div
                                  style={{
                                    fontSize: "0.76rem",
                                    color: "var(--text-muted)",
                                  }}
                                >
                                  Type:{" "}
                                  <strong>
                                    {(q.question_type || "mcq").toUpperCase()}
                                  </strong>{" "}
                                  • Marks: {q.marks}
                                  {q.question_type === "mcq" &&
                                    ` • Correct: Option ${q.correct_answer}`}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={form.is_published}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, is_published: e.target.checked }))
                      }
                    />
                    <span>Publish immediately (visible to students)</span>
                  </label>
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingExam
                      ? "Save Changes"
                      : "Create Examination"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Examination"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.exam_name}"?`
            : ""
        }
        confirmLabel="Delete Examination"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
