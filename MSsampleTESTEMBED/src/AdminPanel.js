// src/AdminPanel.js — World-class enterprise admin panel
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Select from "react-select";
import {
  KeyRound, LayoutDashboard, UserPlus, ShieldCheck,
  BarChart3, LogOut, ChevronLeft, CheckCircle2, AlertCircle, Info
} from "lucide-react";
import "./AdminPanel.css";

const BASE_URL = "http://localhost:3000";

// Custom react-select styles matching design system
const selectStyles = {
  control: (base, { isFocused }) => ({
    ...base,
    minHeight: 46,
    borderRadius: 12,
    borderColor: isFocused ? "#6366f1" : "rgba(15,23,42,0.12)",
    boxShadow: isFocused ? "0 0 0 4px rgba(99,102,241,0.12)" : "none",
    background: isFocused ? "#fff" : "#F7F8FC",
    "&:hover": { borderColor: "#6366f1" },
    fontSize: 14,
    fontFamily: "Inter, sans-serif",
  }),
  option: (base, { isFocused, isSelected }) => ({
    ...base,
    background: isSelected ? "#6366f1" : isFocused ? "rgba(99,102,241,0.08)" : "transparent",
    color: isSelected ? "#fff" : "#0F172A",
    borderRadius: 8,
    margin: "2px 4px",
    width: "calc(100% - 8px)",
    fontSize: 14,
  }),
  menu: (base) => ({ ...base, borderRadius: 12, boxShadow: "0 8px 32px rgba(15,23,42,0.12)", border: "1px solid rgba(15,23,42,0.08)" }),
  multiValue: (base) => ({ ...base, background: "rgba(99,102,241,0.10)", borderRadius: 6 }),
  multiValueLabel: (base) => ({ ...base, color: "#4f46e5", fontWeight: 600, fontSize: 13 }),
  multiValueRemove: (base) => ({ ...base, color: "#6366f1", ":hover": { background: "rgba(99,102,241,0.20)", color: "#4f46e5" } }),
};

function StatusMessage({ message }) {
  if (!message.text) return null;
  const Icon = message.type === "success" ? CheckCircle2 : message.type === "error" ? AlertCircle : Info;
  return (
    <div className={`ap-message ${message.type}`}>
      <Icon size={16} style={{ flexShrink: 0, marginTop: 1 }} />
      {message.text}
    </div>
  );
}

const navItems = [
  { key: "credentials", label: "SP Credentials",      icon: <KeyRound size={16} /> },
  { key: "resources",   label: "Workspaces & Reports", icon: <LayoutDashboard size={16} /> },
  { key: "create-user", label: "Create User",          icon: <UserPlus size={16} /> },
  { key: "access",      label: "Manage Access",        icon: <ShieldCheck size={16} /> },
];

export default function AdminPanel({ user, workspaces, fetchWorkspaces }) {
  const navigate = useNavigate();
  const [section, setSection] = useState("credentials");
  const [msg, setMsg]         = useState({ text: "", type: "" });

  // Creds
  const [storedCreds, setStoredCreds]     = useState(null);
  const [editingCreds, setEditingCreds]   = useState(false);
  const [creds, setCreds]                 = useState({ tenantId: "", clientId: "", clientSecret: "" });

  // Create user
  const [userForm, setUserForm] = useState({ firstName: "", lastName: "", password: "" });
  const domain = user.username.includes("@") ? user.username.split("@")[1] : "";

  // Resources
  const [resTab, setResTab]               = useState("workspaces");
  const [wsForm, setWsForm]               = useState({ id: "", name: "" });
  const [repForm, setRepForm]             = useState({ id: "", name: "", wsName: "" });

  // Access
  const [clientUsers, setClientUsers]     = useState([]);
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [access, setAccess]               = useState({
    userId: null, userEmail: "",
    origWs: [], origRep: [],
    selWs: [], selRep: [],
  });

  // Load stored creds on mount
  useEffect(() => {
    fetch(`${BASE_URL}/admin/getCredentials?adminUsername=${user.username}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.credentials) {
          setStoredCreds(d.credentials);
          setCreds({ tenantId: d.credentials.tenant_id, clientId: d.credentials.client_id, clientSecret: d.credentials.client_secret });
        }
      }).catch(() => {});
  }, [user.username]);

  // Load users when access tab opens
  useEffect(() => {
    if (section !== "access") return;
    fetch(`${BASE_URL}/admin/getClientUsers?adminUsername=${user.username}`)
      .then((r) => r.json())
      .then((d) => { if (d.success) setClientUsers(d.users); })
      .catch(console.error);
  }, [section, user.username]);

  const changeSection = (key) => { setSection(key); setMsg({ text: "", type: "" }); };

  // ── Submit credentials ───────────────────────────────
  const submitCreds = async (e) => {
    e.preventDefault(); setMsg({ text: "", type: "" });
    try {
      const res  = await fetch(`${BASE_URL}/admin/validateAndStoreCredentials`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, tenant_id: creds.tenantId, client_id: creds.clientId, client_secret: creds.clientSecret }),
      });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      if (data.success) {
        setStoredCreds({ tenant_id: creds.tenantId, client_id: creds.clientId, client_secret: creds.clientSecret });
        setEditingCreds(false);
      }
    } catch { setMsg({ text: "Failed to validate credentials.", type: "error" }); }
  };

  // ── Create user ──────────────────────────────────────
  const submitUser = async (e) => {
    e.preventDefault(); setMsg({ text: "", type: "" });
    const username = `${userForm.firstName.trim().toLowerCase()}.${userForm.lastName.trim().toLowerCase()}@${domain}`;
    try {
      const res  = await fetch(`${BASE_URL}/admin/createUserAccount`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, newUserUsername: username, newUserPassword: userForm.password }),
      });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      if (data.success) setUserForm({ firstName: "", lastName: "", password: "" });
    } catch { setMsg({ text: "Error creating user.", type: "error" }); }
  };

  // ── Add workspace ────────────────────────────────────
  const submitWs = async (e) => {
    e.preventDefault(); setMsg({ text: "", type: "" });
    try {
      const res  = await fetch(`${BASE_URL}/admin/addWorkspace`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, workspaceId: wsForm.id.trim(), workspaceName: wsForm.name.trim() }),
      });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      if (data.success) { setWsForm({ id: "", name: "" }); fetchWorkspaces?.(); }
    } catch { setMsg({ text: "Error adding workspace.", type: "error" }); }
  };

  // ── Add report ───────────────────────────────────────
  const submitRep = async (e) => {
    e.preventDefault(); setMsg({ text: "", type: "" });
    const ws = (workspaces || []).find((w) => w.name === repForm.wsName);
    if (!ws) { setMsg({ text: "Please select a valid workspace.", type: "error" }); return; }
    try {
      const res  = await fetch(`${BASE_URL}/admin/addReport`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, reportId: repForm.id.trim(), reportName: repForm.name.trim(), workspaceId: ws.id }),
      });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      if (data.success) { setRepForm({ id: "", name: "", wsName: "" }); fetchWorkspaces?.(); }
    } catch { setMsg({ text: "Error adding report.", type: "error" }); }
  };

  // ── Delete workspace/report ──────────────────────────
  const deleteWs  = async (id) => {
    try {
      const res  = await fetch(`${BASE_URL}/admin/deleteWorkspace`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ adminUsername: user.username, workspaceId: id }) });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      fetchWorkspaces?.();
    } catch { setMsg({ text: "Error deleting workspace.", type: "error" }); }
  };
  const deleteRep = async (id) => {
    try {
      const res  = await fetch(`${BASE_URL}/admin/deleteReport`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ adminUsername: user.username, reportId: id }) });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      fetchWorkspaces?.();
    } catch { setMsg({ text: "Error deleting report.", type: "error" }); }
  };

  // ── Apply access changes ─────────────────────────────
  const applyAccess = async () => {
    if (!access.userId) { setMsg({ text: "Please select a user first.", type: "error" }); return; }
    const revokedWs = access.origWs.filter((w) => !access.selWs.includes(w));
    const grantedWs = access.selWs.filter((w) => !access.origWs.includes(w));
    const revokedRep = access.origRep.filter((r) => !access.selRep.includes(r));
    let grantedRep   = access.selRep.filter((r) => !access.origRep.includes(r));
    grantedWs.forEach((wsId) => {
      const wsObj = workspaces.find((w) => w.id === wsId);
      if (wsObj && !wsObj.reports.some((r) => access.selRep.includes(r.id))) {
        wsObj.reports.forEach((r) => { if (!grantedRep.includes(r.id)) grantedRep.push(r.id); });
      }
    });
    try {
      setMsg({ text: "Applying changes…", type: "info" });
      await fetch(`${BASE_URL}/admin/revokeAccess`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, targetUserUsername: access.userEmail, workspaceIds: revokedWs, reportIds: revokedRep }) });
      await fetch(`${BASE_URL}/admin/assignAccess`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, targetUserUsername: access.userEmail, workspaceIds: grantedWs, reportIds: grantedRep }) });
      setMsg({ text: "Access updated successfully.", type: "success" });
      setAccess((prev) => ({ ...prev, origWs: [...prev.selWs], origRep: [...prev.selRep] }));
    } catch { setMsg({ text: "Failed to apply changes.", type: "error" }); }
  };

  const reportOptions = (workspaces || [])
    .filter((ws) => access.selWs.includes(ws.id))
    .flatMap((ws) => ws.reports.map((r) => ({ value: r.id, label: `${ws.name} — ${r.name}` })));

  const initial = user.username.charAt(0).toUpperCase();

  return (
    <div className="ap-shell">
      {/* Sidebar */}
      <aside className="ap-sidebar">
        <div className="ap-sidebar-top">
          <div className="ap-logo-mark"><BarChart3 size={18} color="#fff" strokeWidth={2.5} /></div>
          <span className="ap-logo-name">Admin Panel</span>
        </div>

        <div className="ap-nav-section-label">Management</div>
        <nav className="ap-nav">
          {navItems.map(({ key, label, icon }) => (
            <button key={key} className={`ap-nav-item ${section === key ? "active" : ""}`} onClick={() => changeSection(key)}>
              {icon} {label}
            </button>
          ))}
        </nav>

        <div className="ap-sidebar-footer">
          <div className="ap-user-chip" onClick={() => navigate("/profile")}>
            <div className="ap-user-avatar">{initial}</div>
            <div>
              <div className="ap-user-info-name">{user.username}</div>
              <div className="ap-user-info-role">Client Admin</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="ap-main">
        {/* Topbar */}
        <div className="ap-topbar">
          <div className="ap-topbar-left">
            <span className="ap-topbar-title">{navItems.find((n) => n.key === section)?.label}</span>
            <span className="ap-topbar-sub">Manage your Power BI workspace</span>
          </div>
          <div className="ap-topbar-right">
            <button className="ap-btn ap-btn-ghost" onClick={() => navigate("/")}>
              <ChevronLeft size={14} /> Dashboard
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="ap-content">

          {/* ── Credentials ──────────────────────────── */}
          {section === "credentials" && (
            <div className="ap-card">
              <div className="ap-card-header">
                <div className="ap-card-title">Service Principal Credentials</div>
                <div className="ap-card-desc">Connect your Azure AD app to enable secure Power BI report embedding for your users.</div>
              </div>

              {storedCreds && !editingCreds ? (
                <>
                  <div className="ap-cred-grid">
                    <div className="ap-cred-row">
                      <span className="ap-cred-label">Tenant ID</span>
                      <span className="ap-cred-value">{storedCreds.tenant_id}</span>
                    </div>
                    <div className="ap-cred-row">
                      <span className="ap-cred-label">Client ID</span>
                      <span className="ap-cred-value">{storedCreds.client_id}</span>
                    </div>
                    <div className="ap-cred-row">
                      <span className="ap-cred-label">Secret</span>
                      <span className="ap-cred-value">••••••••••••••••••••</span>
                    </div>
                  </div>
                  <button className="ap-btn ap-btn-primary" onClick={() => setEditingCreds(true)}>
                    <KeyRound size={14} /> Edit Credentials
                  </button>
                </>
              ) : (
                <form className="ap-form" onSubmit={submitCreds}>
                  <div className="ap-field">
                    <label className="ap-label">Tenant ID</label>
                    <input className="ap-input" value={creds.tenantId} onChange={(e) => setCreds({ ...creds, tenantId: e.target.value })} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" required />
                  </div>
                  <div className="ap-field">
                    <label className="ap-label">Client ID</label>
                    <input className="ap-input" value={creds.clientId} onChange={(e) => setCreds({ ...creds, clientId: e.target.value })} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" required />
                  </div>
                  <div className="ap-field">
                    <label className="ap-label">Client Secret</label>
                    <input className="ap-input" type="password" value={creds.clientSecret} onChange={(e) => setCreds({ ...creds, clientSecret: e.target.value })} placeholder="Your Azure AD client secret" required />
                  </div>
                  <div className="ap-form-actions">
                    <button type="submit" className="ap-btn ap-btn-primary"><CheckCircle2 size={14} /> Verify & Store</button>
                    {storedCreds && <button type="button" className="ap-btn ap-btn-ghost" onClick={() => { setEditingCreds(false); setMsg({ text: "", type: "" }); }}>Cancel</button>}
                  </div>
                </form>
              )}
              <StatusMessage message={msg} />
            </div>
          )}

          {/* ── Resources ────────────────────────────── */}
          {section === "resources" && (
            <div className="ap-card">
              <div className="ap-card-header">
                <div className="ap-card-title">Workspaces & Reports</div>
                <div className="ap-card-desc">Register Power BI workspaces and reports that users can access.</div>
              </div>

              <div className="ap-tabs">
                <button className={`ap-tab ${resTab === "workspaces" ? "active" : ""}`} onClick={() => setResTab("workspaces")}>Workspaces</button>
                <button className={`ap-tab ${resTab === "reports"    ? "active" : ""}`} onClick={() => setResTab("reports")}>Reports</button>
              </div>

              {resTab === "workspaces" && (
                <>
                  <form className="ap-form" onSubmit={submitWs} style={{ maxWidth: "100%" }}>
                    <div className="ap-form-row">
                      <div className="ap-field">
                        <label className="ap-label">Workspace ID</label>
                        <input className="ap-input" value={wsForm.id} onChange={(e) => setWsForm({ ...wsForm, id: e.target.value })} placeholder="Power BI workspace GUID" required />
                      </div>
                      <div className="ap-field">
                        <label className="ap-label">Display Name</label>
                        <input className="ap-input" value={wsForm.name} onChange={(e) => setWsForm({ ...wsForm, name: e.target.value })} placeholder="e.g. Sales Analytics" required />
                      </div>
                    </div>
                    <div className="ap-form-actions">
                      <button type="submit" className="ap-btn ap-btn-primary"><LayoutDashboard size={14} /> Add Workspace</button>
                    </div>
                  </form>
                  <div className="ap-divider" />
                  <div className="ap-table-wrap">
                    <table className="ap-table">
                      <thead><tr><th>Workspace Name</th><th>Workspace ID</th><th style={{ width: 80 }}>Action</th></tr></thead>
                      <tbody>
                        {(workspaces || []).map((ws) => (
                          <tr key={ws.id}>
                            <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{ws.name}</td>
                            <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{ws.id}</td>
                            <td><button className="ap-btn ap-btn-danger ap-btn-sm" onClick={() => deleteWs(ws.id)}>Delete</button></td>
                          </tr>
                        ))}
                        {!workspaces?.length && <tr><td colSpan={3} className="ap-table-empty">No workspaces registered yet.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {resTab === "reports" && (
                <>
                  <form className="ap-form" onSubmit={submitRep} style={{ maxWidth: "100%" }}>
                    <div className="ap-form-row">
                      <div className="ap-field">
                        <label className="ap-label">Report ID</label>
                        <input className="ap-input" value={repForm.id} onChange={(e) => setRepForm({ ...repForm, id: e.target.value })} placeholder="Power BI report GUID" required />
                      </div>
                      <div className="ap-field">
                        <label className="ap-label">Report Name</label>
                        <input className="ap-input" value={repForm.name} onChange={(e) => setRepForm({ ...repForm, name: e.target.value })} placeholder="e.g. Monthly Dashboard" required />
                      </div>
                    </div>
                    <div className="ap-field">
                      <label className="ap-label">Workspace</label>
                      <select className="ap-select" value={repForm.wsName} onChange={(e) => setRepForm({ ...repForm, wsName: e.target.value })} required>
                        <option value="">Select workspace…</option>
                        {(workspaces || []).map((ws) => <option key={ws.id} value={ws.name}>{ws.name}</option>)}
                      </select>
                    </div>
                    <div className="ap-form-actions">
                      <button type="submit" className="ap-btn ap-btn-primary"><BarChart3 size={14} /> Add Report</button>
                    </div>
                  </form>
                  <div className="ap-divider" />
                  <div className="ap-table-wrap">
                    <table className="ap-table">
                      <thead><tr><th>Report Name</th><th>Report ID</th><th>Workspace</th><th style={{ width: 80 }}>Action</th></tr></thead>
                      <tbody>
                        {(workspaces || []).flatMap((ws) => ws.reports.map((r) => ({ ...r, wsName: ws.name }))).map((r) => (
                          <tr key={r.id}>
                            <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{r.name}</td>
                            <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{r.id}</td>
                            <td>{r.wsName}</td>
                            <td><button className="ap-btn ap-btn-danger ap-btn-sm" onClick={() => deleteRep(r.id)}>Delete</button></td>
                          </tr>
                        ))}
                        {!(workspaces || []).flatMap((w) => w.reports).length && <tr><td colSpan={4} className="ap-table-empty">No reports registered yet.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              <StatusMessage message={msg} />
            </div>
          )}

          {/* ── Create User ──────────────────────────── */}
          {section === "create-user" && (
            <div className="ap-card">
              <div className="ap-card-header">
                <div className="ap-card-title">Create User Account</div>
                <div className="ap-card-desc">Add a new user under your domain. They'll receive a welcome email with their temporary credentials.</div>
              </div>
              <form className="ap-form" onSubmit={submitUser}>
                <div className="ap-form-row">
                  <div className="ap-field">
                    <label className="ap-label">First Name</label>
                    <input className="ap-input" value={userForm.firstName} onChange={(e) => setUserForm({ ...userForm, firstName: e.target.value })} placeholder="Jane" required />
                  </div>
                  <div className="ap-field">
                    <label className="ap-label">Last Name</label>
                    <input className="ap-input" value={userForm.lastName} onChange={(e) => setUserForm({ ...userForm, lastName: e.target.value })} placeholder="Smith" required />
                  </div>
                </div>
                <div className="ap-field">
                  <label className="ap-label">Account Domain</label>
                  <input className="ap-input" value={`@${domain}`} disabled />
                </div>
                <div className="ap-field">
                  <label className="ap-label">Temporary Password</label>
                  <input className="ap-input" type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} placeholder="Min. 8 characters" required />
                </div>
                <div className="ap-form-actions">
                  <button type="submit" className="ap-btn ap-btn-primary"><UserPlus size={14} /> Create User</button>
                </div>
              </form>
              <StatusMessage message={msg} />
            </div>
          )}

          {/* ── Manage Access ────────────────────────── */}
          {section === "access" && (
            <div className="ap-card">
              <div className="ap-card-header">
                <div className="ap-card-title">Manage Access</div>
                <div className="ap-card-desc">Configure workspace and report permissions for your users.</div>
              </div>
              <div className="ap-form" style={{ maxWidth: "100%" }}>
                <div className="ap-field">
                  <label className="ap-label">Select User</label>
                  <Select
                    styles={selectStyles}
                    options={clientUsers.map((u) => ({ value: u.id, label: u.username }))}
                    value={access.userId ? { value: access.userId, label: access.userEmail } : null}
                    onChange={async (opt) => {
                      if (!opt) return;
                      setLoadingAccess(true);
                      try {
                        const res  = await fetch(`${BASE_URL}/admin/getUserAccess?adminUsername=${user.username}&targetUserId=${opt.value}`);
                        const data = await res.json();
                        if (data.success) {
                          setAccess({ userId: opt.value, userEmail: opt.label, origWs: data.workspaceIds, origRep: data.reportIds, selWs: data.workspaceIds, selRep: data.reportIds });
                        }
                      } catch {} finally { setLoadingAccess(false); }
                    }}
                    placeholder="Search users…"
                  />
                </div>

                {loadingAccess && <div style={{ color: "var(--text-muted)", fontSize: 14 }}>Loading user access…</div>}

                {!loadingAccess && access.userId && (
                  <>
                    <div className="ap-field">
                      <label className="ap-label">Workspaces</label>
                      <Select
                        styles={selectStyles}
                        isMulti
                        options={(workspaces || []).map((ws) => ({ value: ws.id, label: ws.name }))}
                        value={access.selWs.map((id) => { const ws = (workspaces || []).find((w) => w.id === id); return ws ? { value: id, label: ws.name } : null; }).filter(Boolean)}
                        onChange={(opts) => {
                          const ids = opts.map((o) => o.value);
                          const removed = access.selWs.filter((id) => !ids.includes(id));
                          const updRep = access.selRep.filter((rId) => {
                            const parent = (workspaces || []).find((w) => w.reports.some((r) => r.id === rId));
                            return parent ? !removed.includes(parent.id) : true;
                          });
                          setAccess((prev) => ({ ...prev, selWs: ids, selRep: updRep }));
                        }}
                        placeholder="Assign workspaces…"
                      />
                    </div>
                    <div className="ap-field">
                      <label className="ap-label">Reports <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>(leave empty for all)</span></label>
                      <Select
                        styles={selectStyles}
                        isMulti
                        options={reportOptions}
                        value={access.selRep.map((rId) => reportOptions.find((o) => o.value === rId) || null).filter(Boolean)}
                        onChange={(opts) => setAccess((prev) => ({ ...prev, selRep: opts.map((o) => o.value) }))}
                        placeholder="Assign specific reports…"
                      />
                    </div>
                    <div className="ap-form-actions">
                      <button type="button" className="ap-btn ap-btn-primary" onClick={applyAccess}>
                        <ShieldCheck size={14} /> Apply Changes
                      </button>
                    </div>
                  </>
                )}
              </div>
              <StatusMessage message={msg} />
            </div>
          )}

        </div>
      </div>
    </div>
  );
}