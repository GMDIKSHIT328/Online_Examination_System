import React from "react";
import { Link } from "react-router-dom";
import { BrandIcon, ExamIcon, StudentsIcon } from "../components/Icons";

export default function LandingPage() {
  return (
    <div className="auth-shell">
      <header className="auth-header">
        <div className="brand-mark">
          <span className="brand-icon">
            <BrandIcon />
          </span>
          <span>ExamEval Platform</span>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <Link to="/student/login" className="btn btn-secondary btn-sm">
            Student Login
          </Link>
          <Link to="/admin/login" className="btn btn-primary btn-sm">
            Admin Portal
          </Link>
        </div>
      </header>

      <div className="auth-container">
        <div className="auth-card auth-card-wide">
          <span className="badge badge-blue" style={{ marginBottom: 12 }}>
            Online Examination Evaluation System
          </span>
          <h1 className="auth-title" style={{ fontSize: "1.85rem" }}>
            Select Your Portal
          </h1>
          <p className="auth-subtitle" style={{ marginBottom: 12 }}>
            Secure role-based examination platform with automated evaluation,
            timed assessments, and real-time performance analytics.
          </p>

          <div className="portal-grid">
            <div className="portal-card">
              <div>
                <div className="stat-icon" style={{ marginBottom: 14 }}>
                  <StudentsIcon />
                </div>
                <h3>Student Portal</h3>
                <p>
                  Register your student account, view published examinations,
                  complete timed assessments, and review your evaluated scores.
                </p>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link to="/student/login" className="btn btn-primary">
                  Student Login
                </Link>
                <Link to="/student/register" className="btn btn-secondary">
                  Register Account
                </Link>
              </div>
            </div>

            <div className="portal-card">
              <div>
                <div
                  className="stat-icon"
                  style={{
                    marginBottom: 14,
                    background: "#0f172a",
                    color: "#fff",
                  }}
                >
                  <ExamIcon />
                </div>
                <h3>Administrator Portal</h3>
                <p>
                  Manage the MCQ question bank, configure examinations and
                  negative marking rules, monitor attempts, and export CSV results.
                </p>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link to="/admin/login" className="btn btn-secondary">
                  Administrator Sign In
                </Link>
                <Link to="/admin/register" className="btn btn-primary">
                  Create Admin Account
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
