import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandIcon } from "../components/Icons";
import { api } from "../services/api";

export default function StudentRegister() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    student_id: "",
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
      await api.studentRegister({
        name: form.name.trim(),
        student_id: form.student_id.trim(),
        email: form.email.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
      });
      navigate("/student/login", {
        state: {
          registeredMessage:
            "Registration successful! Please log in with your credentials.",
        },
      });
    } catch (err) {
      setError(err.message || "Registration failed.");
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
          Already Registered? Sign In
        </Link>
      </header>

      <div className="auth-container">
        <div className="auth-card" style={{ maxWidth: 480 }}>
          <span className="badge badge-blue" style={{ marginBottom: 12 }}>
            Student Registration
          </span>
          <h1 className="auth-title">Create Student Account</h1>
          <p className="auth-subtitle">
            Register with your unique Student ID and email address to access
            online examinations.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="reg-name">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                className="form-input"
                placeholder="e.g. Priya Sharma"
                value={form.name}
                onChange={handleChange("name")}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="reg-sid">
                  Student ID
                </label>
                <input
                  id="reg-sid"
                  type="text"
                  className="form-input"
                  placeholder="e.g. CS2026001"
                  value={form.student_id}
                  onChange={handleChange("student_id")}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-email">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  className="form-input"
                  placeholder="priya@university.edu"
                  value={form.email}
                  onChange={handleChange("email")}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="reg-pass">
                  Password
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  className="form-input"
                  placeholder="Min. 6 characters"
                  value={form.password}
                  onChange={handleChange("password")}
                  required
                  minLength={6}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-confirm">
                  Confirm Password
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  className="form-input"
                  placeholder="Re-enter password"
                  value={form.confirm_password}
                  onChange={handleChange("confirm_password")}
                  required
                  minLength={6}
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 6 }}
              disabled={loading}
            >
              {loading ? "Creating Account..." : "Register Student Account"}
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
            Already have an account?{" "}
            <Link to="/student/login">Sign in here</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
