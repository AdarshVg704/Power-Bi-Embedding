// src/SuperAdminPanel.js — World-class elevated super admin
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, UserCog, Users, ChevronLeft, CheckCircle2, AlertCircle } from "lucide-react";
import "./AdminPanel.css";

const BASE_URL = "http://localhost:3000";

function StatusMessage({ message }) {
  if (!message.text) return null;
  const Icon = message.type === "success" ? CheckCircle2 : AlertCircle;
  return (
    <div className={`ap-message ${message.type}`}>
      <Icon size={16} style={{ flexShrink: 0, marginTop: 1 }} />
      {message.text}
    </div>
  );
}

export default function SuperAdminPanel({ user }) {
  const navigate = useNavigate();
  const [section, setSection]       = useState("create");
  const [msg, setMsg]               = useState({ text: "", type: "" });
  const [clientAdmins, setClientAdmins] = useState([]);
  const [form, setForm]             = useState({ fname: "", lname: "", mgmt: "", domain: "", password: "" });

  useEffect(() => { loadAdmins(); }, []);

  const loadAdmins = async () => {
    try {
      const res  = await fetch(`${BASE_URL}/admin/getClientAdmins`);
      const data = await res.json();
      if (data.success) setClientAdmins(data.clientAdmins);
    } catch (e) { console.error(e); }
  };

  const changeSection = (key) => { setSection(key); setMsg({ text: "", type: "" }); };

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submitAdmin = async (e) => {
    e.preventDefault(); setMsg({ text: "", type: "" });
    const dmn = form.domain.trim().toLowerCase();
    if (!/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(dmn)) {
      setMsg({ text: "Enter a valid domain (e.g. company.com)", type: "error" }); return;
    }
    const email = `${form.fname.trim().toLowerCase()}.${form.lname.trim().toLowerCase()}@${dmn}`;
    try {
      const res  = await fetch(`${BASE_URL}/admin/createClientAdmin`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, newClientAdminUsername: email, managementUsername: form.mgmt.trim(), newClientAdminTempPassword: form.password }),
      });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      if (data.success) { setForm({ fname: "", lname: "", mgmt: "", domain: "", password: "" }); loadAdmins(); }
    } catch { setMsg({ text: "Error creating client admin.", type: "error" }); }
  };

  const toggleStatus = async (userId) => {
    try {
      const res  = await fetch(`${BASE_URL}/admin/toggleUserStatus`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, userId }),
      });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      loadAdmins();
    } catch { setMsg({ text: "Error updating status.", type: "error" }); }
  };

  const fmt = (d) => d ? new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";
  const initial = user.username.charAt(0).toUpperCase();

  return (
    <div className="ap-shell">
      {/* Sidebar */}
      <aside className="ap-sidebar">
        <div className="ap-sidebar-top">
          <div className="ap-logo-mark"><BarChart3 size={18} color="#fff" strokeWidth={2.5} /></div>
          <span className="ap-logo-name">Super Admin</span>
        </div>

        <div className="ap-nav-section-label">Administration</div>
        <nav className="ap-nav">
          <button className={`ap-nav-item ${section === "create" ? "active" : ""}`} onClick={() => changeSection("create")}>
            <UserCog size={16} /> Create Client Admin
          </button>
          <button className={`ap-nav-item ${section === "manage" ? "active" : ""}`} onClick={() => changeSection("manage")}>
            <Users size={16} /> User Management
          </button>
        </nav>

        <div className="ap-sidebar-footer">
          <div className="ap-user-chip" onClick={() => navigate("/profile")}>
            <div className="ap-user-avatar">{initial}</div>
            <div>
              <div className="ap-user-info-name">{user.username}</div>
              <div className="ap-user-info-role">Super Admin</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="ap-main">
        {/* Topbar */}
        <div className="ap-topbar">
          <div className="ap-topbar-left">
            <span className="ap-topbar-title">{section === "create" ? "Create Client Admin" : "User Management"}</span>
            <span className="ap-topbar-sub">
              {section === "create" ? "Onboard new client administrators" : "Monitor and control all user accounts"}
            </span>
          </div>
          <div className="ap-topbar-right">
            <button className="ap-btn ap-btn-ghost" onClick={() => navigate("/")}>
              <ChevronLeft size={14} /> Dashboard
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="ap-content">

          {/* ── Create Client Admin ──────────────────── */}
          {section === "create" && (
            <div className="ap-card">
              <div className="ap-card-header">
                <div className="ap-card-title">Onboard a New Client Admin</div>
                <div className="ap-card-desc">The account will be created and a welcome email sent with temporary credentials.</div>
              </div>
              <form className="ap-form" onSubmit={submitAdmin}>
                <div className="ap-form-row">
                  <div className="ap-field">
                    <label className="ap-label">First Name</label>
                    <input className="ap-input" name="fname" value={form.fname} onChange={handleChange} placeholder="John" required />
                  </div>
                  <div className="ap-field">
                    <label className="ap-label">Last Name</label>
                    <input className="ap-input" name="lname" value={form.lname} onChange={handleChange} placeholder="Doe" required />
                  </div>
                </div>
                <div className="ap-field">
                  <label className="ap-label">Management Name <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>(display only)</span></label>
                  <input className="ap-input" name="mgmt" value={form.mgmt} onChange={handleChange} placeholder="e.g. Acme Corp" required />
                </div>
                <div className="ap-field">
                  <label className="ap-label">Company Domain</label>
                  <input className="ap-input" name="domain" value={form.domain} onChange={handleChange} placeholder="company.com" required />
                </div>
                <div className="ap-field">
                  <label className="ap-label">Temporary Password</label>
                  <input className="ap-input" type="password" name="password" value={form.password} onChange={handleChange} placeholder="Min. 8 characters" required />
                </div>
                <div className="ap-form-actions">
                  <button type="submit" className="ap-btn ap-btn-primary"><UserCog size={14} /> Create Account</button>
                </div>
              </form>
              <StatusMessage message={msg} />
            </div>
          )}

          {/* ── User Management ──────────────────────── */}
          {section === "manage" && (
            <div className="ap-card">
              <div className="ap-card-header">
                <div className="ap-card-title">All Client Accounts</div>
                <div className="ap-card-desc">View and manage all client admin accounts and their sub-users.</div>
              </div>
              <div className="ap-table-wrap">
                <table className="ap-table">
                  <thead>
                    <tr>
                      <th>Name / Email</th>
                      <th>Role</th>
                      <th>Created</th>
                      <th>Expires</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientAdmins.map((admin) => (
                      <React.Fragment key={admin.id}>
                        <tr>
                          <td>
                            <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text-primary)" }}>{admin.management_username || admin.username.split("@")[0]}</div>
                            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{admin.username}</div>
                          </td>
                          <td><span className="ap-role-badge">Client Admin</span></td>
                          <td style={{ fontSize: 13 }}>{fmt(admin.created_date)}</td>
                          <td style={{ fontSize: 13 }}>{fmt(admin.validity_date)}</td>
                          <td>
                            <span className={`ap-badge ${admin.is_active ? "ap-badge-active" : "ap-badge-inactive"}`}>
                              <span className={`ap-dot ${admin.is_active ? "active" : "inactive"}`} />
                              {admin.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td>
                            <button
                              className={`ap-btn ap-btn-sm ${admin.is_active ? "ap-btn-danger" : "ap-btn-success"}`}
                              onClick={() => toggleStatus(admin.id)}
                            >
                              {admin.is_active ? "Revoke" : "Grant"}
                            </button>
                          </td>
                        </tr>
                        {(admin.users || []).map((usr) => (
                          <tr key={usr.id} className="ap-sub-row">
                            <td style={{ paddingLeft: 48 }}>
                              <div style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>{usr.username}</div>
                            </td>
                            <td><span className="ap-role-badge" style={{ background: "rgba(16,185,129,0.08)", color: "var(--success)", borderColor: "rgba(16,185,129,0.18)" }}>User</span></td>
                            <td style={{ fontSize: 13 }}>{fmt(usr.created_date)}</td>
                            <td style={{ fontSize: 13 }}>{fmt(usr.validity_date)}</td>
                            <td>
                              <span className={`ap-badge ${usr.is_active ? "ap-badge-active" : "ap-badge-inactive"}`}>
                                <span className={`ap-dot ${usr.is_active ? "active" : "inactive"}`} />
                                {usr.is_active ? "Active" : "Inactive"}
                              </span>
                            </td>
                            <td>
                              <button
                                className={`ap-btn ap-btn-sm ${usr.is_active ? "ap-btn-danger" : "ap-btn-success"}`}
                                onClick={() => toggleStatus(usr.id)}
                              >
                                {usr.is_active ? "Revoke" : "Grant"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                    {!clientAdmins.length && (
                      <tr><td colSpan={6} className="ap-table-empty">No client admins found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <StatusMessage message={msg} />
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
