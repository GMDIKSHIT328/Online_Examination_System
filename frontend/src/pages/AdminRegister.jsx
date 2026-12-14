import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandIcon } from "../components/Icons";
import { api } from "../services/api";

export default function AdminRegister() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    confirm_password: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.username.trim().includes(" ")) {
      setError("Username cannot contain spaces.");
      return;
    }
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (form.password !== form.confirm_password) {
      setError("Password and confirm password do not match.");
      return;
    }

    setLoading(true);
    try {
      const created = await api.adminRegister({
        name: form.name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
      });
      navigate("/admin/login", {
        state: {
          registeredMessage:
            "Admin account created! Please sign in using your username and the password you entered.",
          registeredUsername: created.username,
        },
      });
    } catch (err) {
      setError(err.message || "Failed to create admin account.");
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
          Already Have Admin Account? Sign In
        </Link>
      </header>

      <div className="auth-container">
        <div className="auth-card" style={{ maxWidth: 480 }}>
          <span className="badge badge-slate" style={{ marginBottom: 12 }}>
            Administrator Setup
          </span>
          <h1 className="auth-title">Create Admin Account</h1>
          <p className="auth-subtitle">
            Register a new administrator account, then sign in with the password
            you set here.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="admin-reg-name">
                Full Name
              </label>
              <input
                id="admin-reg-name"
                type="text"
                className="form-input"
                placeholder="e.g. Prof. Arvind Rao"
                value={form.name}
                onChange={handleChange("name")}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="admin-reg-username">
                  Username
                </label>
                <input
                  id="admin-reg-username"
                  type="text"
                  className="form-input"
                  placeholder="e.g. prof_arvind"
                  value={form.username}
                  onChange={handleChange("username")}
                  required
                  minLength={3}
                  autoComplete="username"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="admin-reg-email">
                  Email Address
                </label>
                <input
                  id="admin-reg-email"
                  type="email"
                  className="form-input"
                  placeholder="arvind@university.edu"
                  value={form.email}
                  onChange={handleChange("email")}
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="admin-reg-pass">
                  Password
                </label>
                <input
                  id="admin-reg-pass"
                  type="password"
                  className="form-input"
                  placeholder="Min. 6 characters"
                  value={form.password}
                  onChange={handleChange("password")}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="admin-reg-confirm">
                  Confirm Password
                </label>
                <input
                  id="admin-reg-confirm"
                  type="password"
                  className="form-input"
                  placeholder="Re-enter password"
                  value={form.confirm_password}
                  onChange={handleChange("confirm_password")}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 6 }}
              disabled={loading}
            >
              {loading ? "Creating Admin Account..." : "Create Admin Account"}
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
            Already registered as admin?{" "}
            <Link to="/admin/login">Sign in here</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
