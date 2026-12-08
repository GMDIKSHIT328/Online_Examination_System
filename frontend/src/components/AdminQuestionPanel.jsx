import React, { useState } from "react";
import ConfirmModal from "./ConfirmModal";
import { api } from "../services/api";

const QUESTION_TYPE_LABELS = {
  mcq: "MCQ",
  short: "Short Answer",
  long: "Long Answer",
};

const EMPTY_FORM = {
  question_type: "mcq",
  question_text: "",
  option_a: "",
  option_b: "",
  option_c: "",
  option_d: "",
  correct_answer: "A",
  expected_answer: "",
  marks: 1,
  exam_ids: [],
};

export default function AdminQuestionPanel({
  questions,
  exams,
  onRefresh,
  onNotify,
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const examNameMap = Object.fromEntries(
    exams.map((ex) => [ex.id, ex.exam_name])
  );

  const filtered = questions.filter((q) => {
    if (typeFilter !== "all" && q.question_type !== typeFilter) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      q.question_text.toLowerCase().includes(term) ||
      String(q.id).includes(term)
    );
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (q) => {
    setEditingId(q.id);
    setForm({
      question_type: q.question_type || "mcq",
      question_text: q.question_text,
      option_a: q.option_a || "",
      option_b: q.option_b || "",
      option_c: q.option_c || "",
      option_d: q.option_d || "",
      correct_answer: q.correct_answer || "A",
      expected_answer: q.expected_answer || "",
      marks: q.marks,
      exam_ids: q.exam_ids || [],
    });
    setFormError("");
    setModalOpen(true);
  };

  const toggleExam = (examId) => {
    setForm((prev) => {
      const exists = prev.exam_ids.includes(examId);
      return {
        ...prev,
        exam_ids: exists
          ? prev.exam_ids.filter((id) => id !== examId)
          : [...prev.exam_ids, examId],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      const isMcq = form.question_type === "mcq";
      const payload = {
        question_type: form.question_type,
        question_text: form.question_text.trim(),
        option_a: isMcq ? form.option_a.trim() : null,
        option_b: isMcq ? form.option_b.trim() : null,
        option_c: isMcq ? form.option_c.trim() : null,
        option_d: isMcq ? form.option_d.trim() : null,
        correct_answer: isMcq ? form.correct_answer : null,
        expected_answer: !isMcq ? form.expected_answer.trim() || null : null,
        marks: Number(form.marks),
        exam_ids: form.exam_ids,
      };
      if (editingId) {
        await api.updateQuestion(editingId, payload);
        onNotify("success", "Question updated successfully.");
      } else {
        await api.createQuestion(payload);
        onNotify("success", "Question added to the question bank.");
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err.message || "Failed to save question.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteQuestion(deleteTarget.id);
      onNotify("success", `Question #${deleteTarget.id} deleted.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify("error", err.message || "Unable to delete question.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const renderTypeBadge = (qType) => {
    if (qType === "short") {
      return <span className="badge badge-amber">Short Answer</span>;
    }
    if (qType === "long") {
      return <span className="badge badge-slate">Long Answer</span>;
    }
    return <span className="badge badge-blue">MCQ</span>;
  };

  return (
    <>
      <div className="toolbar">
        <div className="toolbar-filters">
          <input
            type="text"
            className="form-input"
            placeholder="Search questions by text or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 250 }}
          />
          <select
            className="form-select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">All Question Types</option>
            <option value="mcq">Multiple Choice (MCQ)</option>
            <option value="short">Short Answer</option>
            <option value="long">Long Answer</option>
          </select>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          + Add Question
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Question Bank ({filtered.length})</h2>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            No questions found. Click "+ Add Question" to add MCQ, short-answer, or long-answer questions.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Type</th>
                  <th>Question</th>
                  <th>Options / Answer Key</th>
                  <th>Marks</th>
                  <th>Assigned Exams</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <strong>#{q.id}</strong>
                    </td>
                    <td>{renderTypeBadge(q.question_type)}</td>
                    <td style={{ minWidth: 220, maxWidth: 340 }}>
                      <div style={{ fontWeight: 600 }}>{q.question_text}</div>
                    </td>
                    <td style={{ minWidth: 220, fontSize: "0.8rem" }}>
                      {q.question_type === "mcq" ? (
                        <>
                          <div>
                            <strong>A:</strong> {q.option_a}
                          </div>
                          <div>
                            <strong>B:</strong> {q.option_b}
                          </div>
                          <div>
                            <strong>C:</strong> {q.option_c}
                          </div>
                          <div>
                            <strong>D:</strong> {q.option_d}
                          </div>
                          <div style={{ marginTop: 4 }}>
                            <span className="badge badge-green">
                              Correct: Option {q.correct_answer}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div>
                          <div style={{ color: "var(--text-secondary)" }}>
                            <strong>
                              {q.question_type === "short"
                                ? "Expected Answer:"
                                : "Model Rubric:"}
                            </strong>{" "}
                            {q.expected_answer ? (
                              <span>{q.expected_answer}</span>
                            ) : (
                              <span style={{ color: "var(--text-muted)" }}>
                                Manual Admin Review
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td>{q.marks}</td>
                    <td style={{ minWidth: 150 }}>
                      {q.exam_ids && q.exam_ids.length > 0 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {q.exam_ids.map((eid) => (
                            <span key={eid} className="badge badge-blue">
                              {examNameMap[eid] || `Exam #${eid}`}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openEdit(q)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          onClick={() => setDeleteTarget(q)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-box modal-box-lg">
            <div className="modal-header">
              <h3>{editingId ? `Edit Question #${editingId}` : "Add New Question"}</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModalOpen(false)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                {formError && <div className="alert alert-error">{formError}</div>}

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Question Type</label>
                    <select
                      className="form-select"
                      value={form.question_type}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          question_type: e.target.value,
                        }))
                      }
                    >
                      <option value="mcq">Multiple Choice (MCQ)</option>
                      <option value="short">Short Answer</option>
                      <option value="long">Long Answer (Descriptive)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Marks</label>
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      max="100"
                      className="form-input"
                      value={form.marks}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, marks: e.target.value }))
                      }
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Question Text</label>
                  <textarea
                    className="form-textarea"
                    value={form.question_text}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, question_text: e.target.value }))
                    }
                    placeholder={`Enter your ${
                      QUESTION_TYPE_LABELS[form.question_type]
                    } question...`}
                    required
                  />
                </div>

                {form.question_type === "mcq" ? (
                  <>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Option A</label>
                        <input
                          type="text"
                          className="form-input"
                          value={form.option_a}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, option_a: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Option B</label>
                        <input
                          type="text"
                          className="form-input"
                          value={form.option_b}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, option_b: e.target.value }))
                          }
                          required
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">Option C</label>
                        <input
                          type="text"
                          className="form-input"
                          value={form.option_c}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, option_c: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Option D</label>
                        <input
                          type="text"
                          className="form-input"
                          value={form.option_d}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, option_d: e.target.value }))
                          }
                          required
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Correct Answer</label>
                      <select
                        className="form-select"
                        value={form.correct_answer}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            correct_answer: e.target.value,
                          }))
                        }
                      >
                        <option value="A">Option A</option>
                        <option value="B">Option B</option>
                        <option value="C">Option C</option>
                        <option value="D">Option D</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="form-group">
                    <label className="form-label">
                      {form.question_type === "short"
                        ? "Expected Answer(s) — Optional (Auto-Evaluation)"
                        : "Model Answer / Grading Rubric — Optional"}
                    </label>
                    <textarea
                      className="form-textarea"
                      value={form.expected_answer}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          expected_answer: e.target.value,
                        }))
                      }
                      placeholder={
                        form.question_type === "short"
                          ? "Enter accepted answer(s) separated by commas (e.g. chmod, change mode). Leave blank for manual grading."
                          : "Enter reference answer or grading points for manual evaluation..."
                      }
                    />
                    <div
                      style={{
                        fontSize: "0.78rem",
                        color: "var(--text-muted)",
                        marginTop: 4,
                      }}
                    >
                      {form.question_type === "short"
                        ? "When provided, student answers matching any comma-separated value (case-insensitive) are auto-graded; otherwise submitted for manual review."
                        : "Long-answer responses are saved for administrator review and manual scoring."}
                    </div>
                  </div>
                )}

                {exams.length > 0 && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">
                      Assign to Examinations (Optional)
                    </label>
                    <div className="question-picker-list">
                      {exams.map((ex) => {
                        const checked = form.exam_ids.includes(ex.id);
                        return (
                          <label
                            key={ex.id}
                            className={`question-picker-item ${
                              checked ? "selected" : ""
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleExam(ex.id)}
                            />
                            <div>
                              <strong>{ex.exam_name}</strong>{" "}
                              <span
                                style={{
                                  fontSize: "0.78rem",
                                  color: "var(--text-muted)",
                                }}
                              >
                                ({ex.is_published ? "Published" : "Draft"} •{" "}
                                {ex.attempt_count || 0} attempts)
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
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
                    : editingId
                    ? "Update Question"
                    : "Create Question"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Question"
        message={
          deleteTarget
            ? `Are you sure you want to delete Question #${deleteTarget.id}? This cannot be undone.`
            : ""
        }
        confirmLabel="Delete Question"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
