import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BrandIcon } from "../components/Icons";
import { api, saveAuthSession } from "../services/api";

export default function StudentLogin({ onLoginSuccess }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const registrationNotice = location.state?.registeredMessage || "";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api.studentLogin(identifier.trim(), password);
      saveAuthSession(data.access_token, data.user);
      onLoginSuccess(data.user);
      navigate("/student");
    } catch (err) {
      setError(err.message || "Invalid email/Student ID or password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <header className="auth-header">
        <Link to="/" className="brand-mark" style={{ textDecoration: "none" }}>
          <span className="brand-icon">
            <BrandIcon />
          </span>
          <span>ExamEval Platform</span>
        </Link>
        <Link to="/admin/login" className="btn btn-secondary btn-sm">
          Admin Login
        </Link>
      </header>

      <div className="auth-container">
        <div className="auth-card">
          <span className="badge badge-blue" style={{ marginBottom: 12 }}>
            Student Portal
          </span>
          <h1 className="auth-title">Student Sign In</h1>
          <p className="auth-subtitle">
            Log in using your registered email address or Student ID to attend
            examinations and view results.
          </p>

          {registrationNotice && (
            <div className="alert alert-success">{registrationNotice}</div>
          )}
          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="student-identifier">
                Email Address or Student ID
              </label>
              <input
                id="student-identifier"
                type="text"
                className="form-input"
                placeholder="e.g. alice@university.edu or STU101"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                autoComplete="username"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="student-password">
                Password
              </label>
              <input
                id="student-password"
                type="password"
                className="form-input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 6 }}
              disabled={loading}
            >
              {loading ? "Signing In..." : "Sign In to Student Dashboard"}
            </button>
          </form>

          <div
            style={{
              marginTop: 20,
              paddingTop: 16,
              borderTop: "1px solid var(--border)",
              textAlign: "center",
              fontSize: "0.88rem",
              color: "var(--text-secondary)",
            }}
          >
            New student?{" "}
            <Link to="/student/register">Create a student account</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
