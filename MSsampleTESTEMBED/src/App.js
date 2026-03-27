// src/App.js — World-class premium dashboard
import React, { useState, useEffect, useRef } from "react";
import { Routes, Route, useNavigate, Link, useLocation } from "react-router-dom";
import { PowerBIEmbed } from "powerbi-client-react";
import { models } from "powerbi-client";
import {
  Search, ChevronRight, ChevronDown, LayoutDashboard,
  BarChart3, User, LogOut, Settings, ExternalLink, FileBarChart2
} from "lucide-react";

import Login from "./Login";
import ProfilePage from "./ProfilePage";
import AdminPanel from "./AdminPanel";
import SuperAdminPanel from "./SuperAdminPanel";
import ResetPassword from "./ResetPassword";
import "./App.css";

const BASE_URL = "http://localhost:3000";

function getRoleLabel(role) {
  if (role === "super_admin")  return "Super Admin";
  if (role === "client_admin") return "Admin";
  return "Viewer";
}

function DashboardLayout({ currentUser, workspaces, fetchWorkspaces, areCredsStored, onLogout }) {
  const navigate = useNavigate();
  const [expanded, setExpanded]         = useState(new Set());
  const [selectedReport, setSelectedReport] = useState(null);
  const [embedToken, setEmbedToken]     = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery]   = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [userFilters, setUserFilters]   = useState([]);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Load filters
  useEffect(() => {
    if (!currentUser?.id) return;
    fetch(`${BASE_URL}/api/getUserFilters/${currentUser.id}`)
      .then((r) => r.json())
      .then((d) => { if (d.success) setUserFilters(d.filters); })
      .catch(() => {});
  }, [currentUser]);

  const loadEmbedToken = async (reportId, workspaceId) => {
    setReportLoading(true);
    try {
      const res  = await fetch(`${BASE_URL}/api/getEmbedToken/${workspaceId}/${reportId}`);
      const data = await res.json();
      if (data.success) setEmbedToken(data.embedToken);
    } catch { console.error("Error getting embed token"); }
    finally { setReportLoading(false); }
  };

  const handleReportClick = async (report, wsId) => {
    setSelectedReport({ ...report, workspaceId: wsId });
    await loadEmbedToken(report.id, wsId);
  };

  const handleSearchChange = (e) => {
    const q = e.target.value.toLowerCase();
    setSearchQuery(q);
    if (q) {
      const toExpand = new Set();
      workspaces.forEach((w) => {
        if (w.reports.some((r) => r.name.toLowerCase().includes(q))) toExpand.add(w.id);
      });
      setExpanded(toExpand);
    }
  };

  const filteredReport = (ws) =>
    ws.reports.filter((r) => r.name.toLowerCase().includes(searchQuery));

  const getFilters = (reportId) => {
    const f = userFilters.filter((f) => f.report_id === reportId);
    if (!f.length) return null;
    return f.map((f) => ({
      $schema: "http://powerbi.com/product/schema#basic",
      target: { table: f.table_name, column: f.column_name },
      operator: f.filter_type,
      values: f.filter_values,
    }));
  };

  const showWorkspaces = !(currentUser.role === "client_admin" && !areCredsStored);
  const initial = currentUser.username.charAt(0).toUpperCase();

  return (
    <div className="app-container">
      {/* ── Sidebar ──────────────────────────────── */}
      <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <div className="sidebar-logo-icon">
              <BarChart3 size={20} color="#fff" strokeWidth={2.5} />
            </div>
            <span className="sidebar-logo-text">BI Portal</span>
          </div>
          <button
            className="collapse-button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
          >
            <ChevronRight
              size={14}
              style={{ transform: sidebarCollapsed ? "none" : "rotate(180deg)", transition: "transform 350ms" }}
            />
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="sidebar-search">
            <div className="sidebar-search-wrap">
              <Search size={13} color="rgba(255,255,255,0.40)" />
              <input
                type="text"
                placeholder="Search reports…"
                value={searchQuery}
                onChange={handleSearchChange}
              />
            </div>
          </div>
        )}

        {!sidebarCollapsed && <div className="sidebar-section-label">Workspaces</div>}

        <div className="sidebar-content">
          {showWorkspaces && workspaces.map((ws, i) => {
            const isOpen = expanded.has(ws.id);
            const reports = filteredReport(ws);
            return (
              <div key={ws.id} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
                <div
                  className={`workspace-item ${isOpen ? "selected" : ""}`}
                  onClick={() => setExpanded((prev) => {
                    const n = new Set(prev);
                    n.has(ws.id) ? n.delete(ws.id) : n.add(ws.id);
                    return n;
                  })}
                >
                  <LayoutDashboard className="ws-icon" size={15} />
                  <span className="ws-name">{ws.name}</span>
                  {!sidebarCollapsed && (
                    <ChevronDown
                      size={13}
                      className={`workspace-chevron ${isOpen ? "open" : ""}`}
                    />
                  )}
                </div>
                {(isOpen || searchQuery) && (
                  <div className="report-list">
                    {reports.map((r) => (
                      <div
                        key={r.id}
                        className={`report-item ${selectedReport?.id === r.id ? "selected" : ""}`}
                        onClick={() => handleReportClick(r, ws.id)}
                      >
                        <FileBarChart2 size={13} />
                        <span>{r.name}</span>
                      </div>
                    ))}
                    {reports.length === 0 && searchQuery && (
                      <div className="report-item" style={{ opacity: 0.5, cursor: "default" }}>No matches</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {showWorkspaces && workspaces.length === 0 && !sidebarCollapsed && (
            <div style={{ padding: "24px 12px", textAlign: "center", color: "rgba(255,255,255,0.25)", fontSize: 13 }}>
              No workspaces yet
            </div>
          )}
        </div>

        {/* Footer user chip */}
        <div className="sidebar-footer">
          <div className="sidebar-footer-user" onClick={() => navigate("/profile")}>
            <div className="sidebar-footer-avatar">{initial}</div>
            <div className="sidebar-footer-info">
              <div className="sidebar-footer-name">{currentUser.username}</div>
              <div className="sidebar-footer-role">{getRoleLabel(currentUser.role)}</div>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Main content ───────────────────────── */}
      <div className="main-content">
        {/* Header */}
        <header className="header">
          <div className="header-search">
            <Search className="header-search-icon" size={15} />
            <input
              type="text"
              placeholder="Search reports…"
              value={searchQuery}
              onChange={handleSearchChange}
            />
            {!searchQuery && <span className="header-search-kbd">⌘K</span>}
          </div>

          <div className="header-actions">
            {(currentUser.role === "super_admin" || currentUser.role === "client_admin") && (
              <Link to="/admin" className="admin-panel-btn">
                <Settings size={14} />
                Admin Panel
              </Link>
            )}

            <div className="profile-dropdown" ref={dropdownRef}>
              <button
                className="profile-btn"
                onClick={() => setDropdownOpen((o) => !o)}
              >
                <div className="profile-btn-avatar">{initial}</div>
                <span className="profile-btn-name">{currentUser.username}</span>
                <ChevronDown
                  size={13}
                  className={`profile-btn-chevron ${dropdownOpen ? "open" : ""}`}
                />
              </button>

              {dropdownOpen && (
                <div className="dropdown-menu">
                  <div className="dropdown-header">
                    <div className="profile-btn-avatar" style={{ width: 38, height: 38, borderRadius: 10, fontSize: 15 }}>{initial}</div>
                    <div>
                      <div className="dropdown-header-name">{currentUser.username}</div>
                      <div className="dropdown-header-sub">{getRoleLabel(currentUser.role)}</div>
                    </div>
                  </div>
                  <div className="dropdown-body">
                    <div className="dropdown-item" onClick={() => { setDropdownOpen(false); navigate("/profile"); }}>
                      <User size={14} /> My Profile
                    </div>
                    {(currentUser.role === "super_admin" || currentUser.role === "client_admin") && (
                      <div className="dropdown-item" onClick={() => { setDropdownOpen(false); navigate("/admin"); }}>
                        <Settings size={14} /> Admin Panel
                      </div>
                    )}
                    <div className="dropdown-divider" />
                    <div className="dropdown-item danger" onClick={onLogout}>
                      <LogOut size={14} /> Sign out
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Report area */}
        <main className="report-container">
          {reportLoading && (
            <div className="loading-overlay">
              <div className="loading-ring" />
            </div>
          )}

          {!selectedReport && !reportLoading && (
            currentUser.role === "client_admin" && !areCredsStored ? (
              <div className="empty-state">
                <div className="empty-state-icon-wrap">
                  <Settings size={32} strokeWidth={1.5} />
                </div>
                <h2>Setup Required</h2>
                <p>Configure your Service Principal credentials in the Admin Panel to connect your Power BI workspaces.</p>
                <Link to="/admin" className="empty-state-link">
                  <Settings size={14} /> Go to Admin Panel
                </Link>
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-state-icon-wrap">
                  <BarChart3 size={32} strokeWidth={1.5} />
                </div>
                <h2>Select a report to view</h2>
                <p>Choose a workspace from the sidebar, then pick a report to start exploring your data insights.</p>
              </div>
            )
          )}

          {!reportLoading && selectedReport && embedToken && (
            <PowerBIEmbed
              embedConfig={{
                type: "report",
                id: selectedReport.id,
                embedUrl: `https://app.powerbi.com/reportEmbed?reportId=${selectedReport.id}`,
                accessToken: embedToken,
                tokenType: models.TokenType.Embed,
                settings: {
                  panes: { filters: { visible: false } },
                  background: models.BackgroundType.Transparent,
                },
                filters: getFilters(selectedReport.id),
              }}
              eventHandlers={new Map([
                ["loaded",   () => console.log("Report loaded")],
                ["rendered", () => console.log("Report rendered")],
                ["error",    (e) => console.error("Embed error:", e)],
              ])}
              cssClassName="report-component"
            />
          )}
        </main>
      </div>
    </div>
  );
}

// Root App
export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser]         = useState(null);
  const [workspaces, setWorkspaces]           = useState([]);
  const [areCredsStored, setAreCredsStored]   = useState(false);
  const navigate  = useNavigate();
  const location  = useLocation();

  // Rehydrate session
  useEffect(() => {
    const stored = localStorage.getItem("BIAuth");
    if (stored) {
      try {
        const { user, spCredsValid } = JSON.parse(stored);
        setIsAuthenticated(true);
        setCurrentUser(user);
        setWorkspaces(user.workspaces || []);
        setAreCredsStored(!!spCredsValid);
      } catch {}
    }
  }, []);

  // Re-check SP creds on route change
  useEffect(() => {
    if (!isAuthenticated || currentUser?.role !== "client_admin") return;
    fetch(`${BASE_URL}/admin/getCredentials?adminUsername=${currentUser.username}`)
      .then((r) => r.json())
      .then((d) => setAreCredsStored(d.success && !!d.credentials))
      .catch(() => setAreCredsStored(false));
  }, [location.pathname, isAuthenticated, currentUser]);

  const fetchWorkspaces = async () => {
    if (!isAuthenticated || currentUser?.role !== "client_admin") return;
    try {
      const resp = await fetch(`${BASE_URL}/admin/getWorkspaces?adminUsername=${currentUser.username}`);
      const d = await resp.json();
      if (d.success) setWorkspaces(d.workspaces);
    } catch {}
  };

  useEffect(() => { fetchWorkspaces(); }, [areCredsStored]);

  const handleLoginSuccess = (loginData) => {
    setIsAuthenticated(true);
    setCurrentUser(loginData.user);
    setWorkspaces(loginData.user.workspaces || []);
    setAreCredsStored(!!loginData.spCredsValid);
    localStorage.setItem("BIAuth", JSON.stringify({ user: loginData.user, spCredsValid: loginData.spCredsValid }));
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setWorkspaces([]);
    setAreCredsStored(false);
    localStorage.removeItem("BIAuth");
    navigate("/");
  };

  if (!isAuthenticated) return <Login onLoginSuccess={handleLoginSuccess} />;

  return (
    <Routes>
      <Route path="/profile" element={
        <ProfilePage
          user={currentUser.username}
          role={currentUser.role}
          workspaces={workspaces.map((w) => ({ id: w.id, name: w.name }))}
          onBack={() => navigate("/")}
          onLogout={handleLogout}
        />
      } />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/admin" element={
        currentUser.role === "super_admin"
          ? <SuperAdminPanel user={currentUser} onLogout={handleLogout} />
          : <AdminPanel user={currentUser} workspaces={workspaces} fetchWorkspaces={fetchWorkspaces} onLogout={handleLogout} />
      } />
      <Route path="/" element={
        <DashboardLayout
          currentUser={currentUser}
          workspaces={workspaces}
          fetchWorkspaces={fetchWorkspaces}
          areCredsStored={areCredsStored}
          onLogout={handleLogout}
        />
      } />
    </Routes>
  );
}