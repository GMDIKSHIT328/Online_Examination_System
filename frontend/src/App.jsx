import React, { useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import AdminDashboard from "./pages/AdminDashboard";
import AdminLogin from "./pages/AdminLogin";
import AdminRegister from "./pages/AdminRegister";
import ExamInterface from "./pages/ExamInterface";
import LandingPage from "./pages/LandingPage";
import StudentDashboard from "./pages/StudentDashboard";
import StudentLogin from "./pages/StudentLogin";
import StudentRegister from "./pages/StudentRegister";
import {
  api,
  clearAuthSession,
  getStoredToken,
  getStoredUser,
  saveAuthSession,
} from "./services/api";

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => getStoredUser());
  const [verifying, setVerifying] = useState(() => Boolean(getStoredToken()));

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setVerifying(false);
      return;
    }
    api
      .getMe()
      .then((freshUser) => {
        saveAuthSession(token, freshUser);
        setUser(freshUser);
      })
      .catch(() => {
        clearAuthSession();
        setUser(null);
      })
      .finally(() => setVerifying(false));
  }, []);

  const handleLogout = () => {
    const currentRole = user?.role;
    clearAuthSession();
    setUser(null);
    navigate(currentRole === "admin" ? "/admin/login" : "/student/login");
  };

  if (verifying) {
    return (
      <div className="loading-box" style={{ minHeight: "100vh" }}>
        <div className="spinner" />
        <span>Verifying session...</span>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />

      <Route
        path="/admin/login"
        element={
          user?.role === "admin" ? (
            <Navigate to="/admin" replace />
          ) : (
            <AdminLogin onLoginSuccess={setUser} />
          )
        }
      />

      <Route
        path="/admin/register"
        element={
          user?.role === "admin" ? (
            <Navigate to="/admin" replace />
          ) : (
            <AdminRegister />
          )
        }
      />

      <Route
        path="/student/login"
        element={
          user?.role === "student" ? (
            <Navigate to="/student" replace />
          ) : (
            <StudentLogin onLoginSuccess={setUser} />
          )
        }
      />

      <Route
        path="/student/register"
        element={
          user?.role === "student" ? (
            <Navigate to="/student" replace />
          ) : (
            <StudentRegister />
          )
        }
      />

      <Route
        path="/admin/*"
        element={
          user?.role === "admin" ? (
            <AdminDashboard user={user} onLogout={handleLogout} />
          ) : (
            <Navigate to="/admin/login" replace />
          )
        }
      />

      <Route
        path="/student"
        element={
          user?.role === "student" ? (
            <StudentDashboard user={user} onLogout={handleLogout} />
          ) : (
            <Navigate to="/student/login" replace />
          )
        }
      />

      <Route
        path="/student/exam/:examId"
        element={
          user?.role === "student" ? (
            <ExamInterface />
          ) : (
            <Navigate to="/student/login" replace />
          )
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
