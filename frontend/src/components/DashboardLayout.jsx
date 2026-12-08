import React, { useState } from "react";
import { BrandIcon, LogoutIcon, MenuIcon } from "./Icons";

export default function DashboardLayout({
  roleLabel,
  userName,
  userSubtext,
  navItems,
  activeTab,
  onSelectTab,
  pageTitle,
  onLogout,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleNavClick = (id) => {
    onSelectTab(id);
    setSidebarOpen(false);
  };

  return (
    <div className="dashboard-layout">
      <div
        className={`sidebar-overlay ${sidebarOpen ? "open" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <span className="brand-icon">
              <BrandIcon />
            </span>
            <span>ExamEval</span>
          </div>
        </div>

        <div className="sidebar-role">
          <div className="sidebar-role-label">{roleLabel}</div>
          <div className="sidebar-role-name">{userName}</div>
          {userSubtext && <div className="sidebar-role-sub">{userSubtext}</div>}
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activeTab === item.id ? "active" : ""}`}
              onClick={() => handleNavClick(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="nav-item"
            onClick={onLogout}
            style={{ color: "#fca5a5" }}
          >
            <LogoutIcon />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle navigation"
            >
              <MenuIcon />
            </button>
            <h1 className="page-title">{pageTitle}</h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="badge badge-blue">{roleLabel}</span>
          </div>
        </header>

        <main className="content-body">{children}</main>
      </div>
    </div>
  );
}
