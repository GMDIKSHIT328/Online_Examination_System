import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandIcon } from "../components/Icons";
import { api, saveAuthSession } from "../services/api";

export default function AdminLogin({ onLoginSuccess }) {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api.adminLogin(username.trim(), password);
      saveAuthSession(data.access_token, data.user);
      onLoginSuccess(data.user);
      navigate("/admin");
    } catch (err) {
      setError(err.message || "Invalid administrator credentials.");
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
        <Link to="/student/login" className="btn btn-secondary btn-sm">
          Switch to Student Portal
        </Link>
      </header>

      <div className="auth-container">
        <div className="auth-card">
          <span className="badge badge-slate" style={{ marginBottom: 12 }}>
            Restricted Access
          </span>
          <h1 className="auth-title">Administrator Login</h1>
          <p className="auth-subtitle">
            Sign in with your administrator credentials to manage questions,
            examinations, and student evaluations.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="admin-username">
                Username
              </label>
              <input
                id="admin-username"
                type="text"
                className="form-input"
                placeholder="Enter admin username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="admin-password">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                className="form-input"
                placeholder="Enter administrator password"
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
              {loading ? "Authenticating..." : "Sign In to Admin Dashboard"}
            </button>
          </form>

          <div
            style={{
              marginTop: 20,
              paddingTop: 16,
              borderTop: "1px solid var(--border)",
              textAlign: "center",
              fontSize: "0.86rem",
              color: "var(--text-secondary)",
            }}
          >
            Are you a student? <Link to="/student/login">Go to Student Login</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
