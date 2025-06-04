// src/App.js
import React, { useState, useEffect } from "react";
import {
  Route,
  Routes,
  useNavigate,
  Link,
  useLocation,
} from "react-router-dom";
import { PowerBIEmbed } from "powerbi-client-react";
import { models } from "powerbi-client";
import {
  Search,
  Layers,
  ChevronLeft,
  ChevronRight,
  User,
  LogOut,
} from "lucide-react";
import { CSSTransition } from "react-transition-group";

import Login from "./Login";
import ProfilePage from "./ProfilePage";
import AdminPanel from "./AdminPanel";
import SuperAdminPanel from "./SuperAdminPanel";
import ResetPassword from "./ResetPassword";
import "./App.css";

const BASE_URL = "http://localhost:3000";

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [embedToken, setEmbedToken] = useState("");
  const [workspaces, setWorkspaces] = useState([]);
  const [expandedWorkspaces, setExpandedWorkspaces] = useState(new Set());
  const [selectedReport, setSelectedReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [userFilters, setUserFilters] = useState([]);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [areCredsStored, setAreCredsStored] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  // Rehydrate auth state from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem("BIAuth");
    if (stored) {
      const { user, spCredsValid } = JSON.parse(stored);
      setIsAuthenticated(true);
      setCurrentUser(user);
      setWorkspaces(user.workspaces);
      setAreCredsStored(spCredsValid);
    }
  }, []);

  // Expose a reusable "refresh" function for workspaces
  const fetchWorkspaces = async () => {
    if (isAuthenticated && currentUser?.role === "client_admin" && areCredsStored) {
      try {
        const resp = await fetch(
          `${BASE_URL}/admin/getWorkspaces?adminUsername=${currentUser.username}`
        );
        const d = await resp.json();
        if (d.success) setWorkspaces(d.workspaces);
      } catch (err) {
        console.error("Could not refresh workspaces", err);
      }
    }
  };

  // Re-check SP creds on navigation
  useEffect(() => {
    if (isAuthenticated && currentUser?.role === "client_admin") {
      fetch(`${BASE_URL}/admin/getCredentials?adminUsername=${currentUser.username}`)
        .then((r) => r.json())
        .then((d) => setAreCredsStored(d.success && !!d.credentials))
        .catch(() => setAreCredsStored(false));
    }
  }, [location.pathname, isAuthenticated, currentUser]);

  // Re-fetch workspaces whenever creds or login state changes
  useEffect(() => {
    fetchWorkspaces();
  }, [areCredsStored, isAuthenticated, currentUser]);

  const getEmbedToken = async (reportId, workspaceId) => {
    try {
      setReportLoading(true);
      const res = await fetch(
        `${BASE_URL}/api/getEmbedToken/${workspaceId}/${reportId}`
      );
      const data = await res.json();
      if (data.success) setEmbedToken(data.embedToken);
      else setError("Failed to get embed token");
    } catch {
      setError("Error getting embed token");
    } finally {
      setReportLoading(false);
    }
  };

  // Handle login and persist
  const handleLoginSuccess = async (loginData) => {
    setIsAuthenticated(true);
    setCurrentUser(loginData.user);
    setWorkspaces(loginData.user.workspaces);
    setAreCredsStored(loginData.spCredsValid);
    localStorage.setItem(
      "BIAuth",
      JSON.stringify({
        user: loginData.user,
        spCredsValid: loginData.spCredsValid,
      })
    );
    try {
      const resp = await fetch(
        `${BASE_URL}/api/getUserFilters/${loginData.user.id}`
      );
      const f = await resp.json();
      if (f.success) setUserFilters(f.filters);
    } catch {}
  };

  const getUserFilter = (filters) => {
    if (!filters?.length) return null;
    return filters.map((f) => ({
      $schema: "http://powerbi.com/product/schema#basic",
      target: { table: f.table_name, column: f.column_name },
      operator: f.filter_type,
      values: f.filter_values,
    }));
  };

  const toggleWorkspace = (wid) => {
    setExpandedWorkspaces((prev) => {
      const next = new Set(prev);
      next.has(wid) ? next.delete(wid) : next.add(wid);
      return next;
    });
  };

  const handleReportSelect = async (rpt, wid) => {
    setSelectedReport(rpt);
    await getEmbedToken(rpt.id, wid);
  };

  const handleSearchChange = (e) => {
    const q = e.target.value.toLowerCase();
    setSearchQuery(q);
    if (q) {
      const expanded = new Set();
      workspaces.forEach((w) => {
        if (w.reports.some((r) => r.name.toLowerCase().includes(q))) {
          expanded.add(w.id);
        }
      });
      setExpandedWorkspaces(expanded);
    } else {
      setExpandedWorkspaces(new Set());
    }
  };

  const getFilteredReports = (ws) =>
    ws.reports.filter((r) => r.name.toLowerCase().includes(searchQuery));

  const handleLogout = () => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setWorkspaces([]);
    setSelectedReport(null);
    setEmbedToken("");
    setExpandedWorkspaces(new Set());
    setIsProfileDropdownOpen(false);
    setIsSidebarCollapsed(false);
    setSearchQuery("");
    setUserFilters([]);
    setError(null);
    setReportLoading(false);
    setAreCredsStored(false);
    localStorage.removeItem("BIAuth");
    navigate("/");
  };

  const toggleProfileDropdown = () => setIsProfileDropdownOpen((o) => !o);
  const handleProfileClick = () => {
    setIsProfileDropdownOpen(false);
    navigate("/profile");
  };

  if (!isAuthenticated) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  const displayedWorkspaces =
    currentUser.role === "client_admin" && !areCredsStored ? [] : workspaces;

  return (
    <Routes>
      <Route
        path="/profile"
        element={
          <ProfilePage
            user={currentUser.username}
            workspaces={workspaces.map((w) => ({
              id: w.id,
              name: w.name,
            }))}
            onBack={() => navigate("/")}
            onLogout={handleLogout}
          />
        }
      />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        path="/admin"
        element={
          currentUser.role === "super_admin" ? (
            <SuperAdminPanel user={currentUser} onLogout={handleLogout} />
          ) : (
            <AdminPanel
              user={currentUser}
              workspaces={workspaces}
              fetchWorkspaces={fetchWorkspaces}
              onLogout={handleLogout}
            />
          )
        }
      />
      <Route
        path="/"
        element={
          <div className="app-container">
            <aside className={`sidebar ${isSidebarCollapsed ? "collapsed" : ""}`}>
              <div className="sidebar-header">
                {!isSidebarCollapsed && <h2>Workspaces</h2>}
                <button
                  className="collapse-button"
                  onClick={() => setIsSidebarCollapsed((c) => !c)}
                  aria-label={
                    isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
                  }
                >
                  {isSidebarCollapsed ? (
                    <ChevronRight size={20} />
                  ) : (
                    <ChevronLeft size={20} />
                  )}
                </button>
              </div>
              <div className="sidebar-content">
                <div className="workspace-list">
                  {displayedWorkspaces.map((ws) => {
                    const filtered = getFilteredReports(ws);
                    return (
                      <div key={ws.id}>
                        <div
                          className={`workspace-item ${
                            expandedWorkspaces.has(ws.id) ? "selected" : ""
                          }`}
                          onClick={() => toggleWorkspace(ws.id)}
                        >
                          <Layers className="report-icon" size={20} />
                          {!isSidebarCollapsed && <span>{ws.name}</span>}
                        </div>
                        {(expandedWorkspaces.has(ws.id) || searchQuery) && (
                          <div className="report-list">
                            {filtered.map((r) => (
                              <div
                                key={r.id}
                                className={`report-item ${
                                  selectedReport?.id === r.id ? "selected" : ""
                                }`}
                                onClick={() => handleReportSelect(r, ws.id)}
                              >
                                <Layers className="report-icon" size={20} />
                                {!isSidebarCollapsed && <span>{r.name}</span>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>
            <div className="main-content">
              <header className="header">
                <div className="search-container">
                  <Search className="search-icon" size={20} />
                  <input
                    type="text"
                    className="search-input"
                    placeholder="Search reports..."
                    value={searchQuery}
                    onChange={handleSearchChange}
                  />
                </div>
                <div className="header-actions">
                  {(currentUser.role === "super_admin" ||
                    currentUser.role === "client_admin") && (
                    <Link to="/admin" className="admin-panel-link">
                      Admin Panel
                    </Link>
                  )}
                  <div className="profile-dropdown">
                    <button
                      className="profile-button"
                      onClick={toggleProfileDropdown}
                      aria-haspopup="true"
                      aria-expanded={isProfileDropdownOpen}
                    >
                      <div className="user-avatar">
                        {currentUser.username.charAt(0).toUpperCase()}
                      </div>
                      <span className="user-name">{currentUser.username}</span>
                      <ChevronRight
                        size={16}
                        className={`dropdown-chevron ${
                          isProfileDropdownOpen ? "open" : ""
                        }`}
                      />
                    </button>
                    {isProfileDropdownOpen && (
                      <div className="dropdown-menu">
                        <div className="dropdown-header">
                          <User size={16} /> {currentUser.username}
                        </div>
                        <div className="dropdown-item" onClick={handleProfileClick}>
                          Profile
                        </div>
                        <div className="dropdown-item" onClick={handleLogout}>
                          Logout <LogOut size={16} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </header>
              <main className="report-container">
                {!selectedReport && !reportLoading && (
                  currentUser.role === "client_admin" && !areCredsStored ? (
                    <div className="empty-state">
                      <p>
                        Please verify your Service Principal credentials in the{" "}
                        <Link to="/admin">Admin Panel</Link> to view workspaces and reports.
                      </p>
                    </div>
                  ) : (
                    <div className="empty-state">
                      <h2>No Report Selected</h2>
                      <p>Select a workspace and report to view insights.</p>
                    </div>
                  )
                )}
                <CSSTransition
                  in={!!selectedReport && !!embedToken}
                  timeout={300}
                  classNames="fade-slide"
                  unmountOnExit
                >
                  {reportLoading ? (
                    <div className="loading-spinner" />
                  ) : selectedReport && embedToken ? (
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
                        filters: getUserFilter(
                          userFilters.filter((f) => f.report_id === selectedReport.id)
                        ),
                      }}
                      eventHandlers={
                        new Map([
                          ["loaded", () => console.log("Report loaded")],
                          ["rendered", () => console.log("Report rendered")],
                          ["error", (e) => console.error("Error:", e)],
                        ])
                      }
                      cssClassName="report-component"
                    />
                  ) : null}
                </CSSTransition>
              </main>
            </div>
          </div>
        }
      />
    </Routes>
  );
}

export default App;