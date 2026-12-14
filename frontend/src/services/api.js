const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const TOKEN_KEY = "exam_portal_token";
const USER_KEY = "exam_portal_user";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveAuthSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function extractErrorMessage(data, fallback) {
  if (!data) return fallback;
  if (typeof data.detail === "string") return data.detail;
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    return data.detail
      .map((item) => {
        const loc = Array.isArray(item.loc)
          ? item.loc.filter((x) => x !== "body").join(".")
          : "";
        return loc ? `${loc}: ${item.msg}` : item.msg;
      })
      .join(" | ");
  }
  return fallback;
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  }

  if (!response.ok) {
    if (response.status === 401 && !options.skipAuthRedirect) {
      clearAuthSession();
    }
    const err = new Error(
      extractErrorMessage(data, `Request failed (${response.status})`)
    );
    err.status = response.status;
    throw err;
  }

  return data;
}

export const api = {
  // Authentication
  adminRegister: (payload) =>
    request("/auth/admin/register", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    }),

  adminLogin: (username, password) =>
    request("/auth/admin/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
      skipAuthRedirect: true,
    }),

  studentRegister: (payload) =>
    request("/auth/student/register", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    }),

  studentLogin: (identifier, password) =>
    request("/auth/student/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
      skipAuthRedirect: true,
    }),

  getMe: () => request("/auth/me"),

  // Admin Overview
  getAdminDashboard: () => request("/admin/dashboard"),

  // Questions
  getQuestions: () => request("/questions"),

  createQuestion: (payload) =>
    request("/admin/questions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateQuestion: (questionId, payload) =>
    request(`/admin/questions/${questionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteQuestion: (questionId) =>
    request(`/admin/questions/${questionId}`, {
      method: "DELETE",
    }),

  // Examinations
  getExams: () => request("/exams"),

  getExamDetail: (examId) => request(`/exams/${examId}`),

  createExam: (payload) =>
    request("/admin/exams", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateExam: (examId, payload) =>
    request(`/admin/exams/${examId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteExam: (examId) =>
    request(`/admin/exams/${examId}`, {
      method: "DELETE",
    }),

  // Submissions
  startExam: (examId) =>
    request(`/exams/${examId}/start`, {
      method: "POST",
    }),

  saveExamProgress: (examId, answers) =>
    request(`/exams/${examId}/progress`, {
      method: "PUT",
      body: JSON.stringify({ answers }),
    }),

  submitExam: (examId, answers) =>
    request(`/exams/${examId}/submit`, {
      method: "POST",
      body: JSON.stringify({ answers }),
    }),

  // Results
  getStudentResults: () => request("/student/results"),

  getStudentResultDetail: (submissionId) =>
    request(`/student/results/${submissionId}`),

  getAdminResults: (params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.set("search", params.search);
    if (params.exam_id) query.set("exam_id", String(params.exam_id));
    if (params.grading_status) query.set("grading_status", params.grading_status);
    if (params.sort_by) query.set("sort_by", params.sort_by);
    if (params.sort_order) query.set("sort_order", params.sort_order);
    const qs = query.toString();
    return request(`/admin/results${qs ? `?${qs}` : ""}`);
  },

  getAdminResultDetail: (submissionId) =>
    request(`/admin/results/${submissionId}`),

  gradeAdminResult: (submissionId, grades) =>
    request(`/admin/results/${submissionId}/grade`, {
      method: "PUT",
      body: JSON.stringify({ grades }),
    }),

  exportResultsCsv: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.set("search", params.search);
    if (params.exam_id) query.set("exam_id", String(params.exam_id));
    if (params.grading_status) query.set("grading_status", params.grading_status);
    if (params.sort_by) query.set("sort_by", params.sort_by);
    if (params.sort_order) query.set("sort_order", params.sort_order);
    const qs = query.toString();
    const token = getStoredToken();
    const response = await fetch(
      `${API_BASE_URL}/admin/results/export${qs ? `?${qs}` : ""}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (!response.ok) {
      throw new Error("Failed to export CSV results.");
    }
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "examination_results.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(url);
  },

  // Students
  getAdminStudents: () => request("/admin/students"),

  getAdminStudentDetail: (studentId) =>
    request(`/admin/students/${encodeURIComponent(studentId)}`),
};
