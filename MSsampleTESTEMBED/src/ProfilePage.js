// src/ProfilePage.js — World-class profile with tabbed layout & danger zone
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart3, User, Lock, LayoutDashboard, LogOut,
  ChevronLeft, CheckCircle2, AlertCircle, Shield
} from "lucide-react";
import "./ProfilePage.css";

const BASE_URL = "http://localhost:3000";

function getRoleLabel(role) {
  if (role === "super_admin")  return "Super Admin";
  if (role === "client_admin") return "Client Admin";
  return "Viewer";
}

export default function ProfilePage({ user = "User", role = "user", workspaces = [], onBack, onLogout }) {
  const navigate  = useNavigate();
  const [tab, setTab]           = useState("account");
  const [pwForm, setPwForm]     = useState({ current: "", next: "" });
  const [msg, setMsg]           = useState({ text: "", type: "" });

  const email    = user.includes("@") ? user : `${user.toLowerCase()}@company.com`;
  const initial  = user.charAt(0).toUpperCase();
  const roleText = getRoleLabel(role);

  const handlePasswordChange = (e) => setPwForm({ ...pwForm, [e.target.name]: e.target.value });

  const savePassword = async () => {
    setMsg({ text: "", type: "" });
    if (!pwForm.current || !pwForm.next) {
      setMsg({ text: "Both fields are required.", type: "error" }); return;
    }
    if (pwForm.next.length < 8) {
      setMsg({ text: "New password must be at least 8 characters.", type: "error" }); return;
    }
    try {
      const res  = await fetch(`${BASE_URL}/api/resetPassword`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: user, currentPassword: pwForm.current, newPassword: pwForm.next }),
      });
      const data = await res.json();
      setMsg({ text: data.message, type: data.success ? "success" : "error" });
      if (data.success) setPwForm({ current: "", next: "" });
    } catch {
      setMsg({ text: "Failed to update password. Try again.", type: "error" });
    }
  };

  const tabs = [
    { key: "account",    label: "Account",       icon: <User size={15} /> },
    { key: "security",   label: "Security",      icon: <Lock size={15} /> },
    { key: "workspaces", label: "Workspaces",    icon: <LayoutDashboard size={15} /> },
  ];

  const StatusMsg = () => {
    if (!msg.text) return null;
    const Icon = msg.type === "success" ? CheckCircle2 : AlertCircle;
    return (
      <div className={`pp-message ${msg.type}`}>
        <Icon size={16} style={{ flexShrink: 0, marginTop: 1 }} />
        {msg.text}
      </div>
    );
  };

  return (
    <div className="pp-shell">
      {/* ── Sidebar ────────────────────────────────── */}
      <aside className="pp-sidebar">
        <div className="pp-sidebar-brand">
          <div className="pp-brand-mark"><BarChart3 size={18} color="#fff" strokeWidth={2.5} /></div>
          <span className="pp-brand-name">BI Portal</span>
        </div>

        {/* Avatar */}
        <div className="pp-avatar-section">
          <div className="pp-avatar-wrap">
            <div className="pp-avatar">{initial}</div>
          </div>
          <div className="pp-avatar-name">{user}</div>
          <div className="pp-avatar-role">{roleText}</div>
        </div>

        {/* Nav */}
        <nav className="pp-nav">
          {tabs.map(({ key, label, icon }) => (
            <button
              key={key}
              className={`pp-nav-item ${tab === key ? "active" : ""}`}
              onClick={() => { setTab(key); setMsg({ text: "", type: "" }); }}
            >
              {icon} {label}
            </button>
          ))}
          <div className="pp-nav-spacer" />
          <button className="pp-nav-item" onClick={onBack || (() => navigate("/"))}>
            <ChevronLeft size={15} /> Back to Dashboard
          </button>
          {onLogout && (
            <button className="pp-nav-item danger" onClick={onLogout}>
              <LogOut size={15} /> Sign out
            </button>
          )}
        </nav>
      </aside>

      {/* ── Main ───────────────────────────────────── */}
      <div className="pp-main">
        <div className="pp-topbar">
          <span className="pp-topbar-title">
            {tab === "account"    ? "Account Information"
           : tab === "security"   ? "Security Settings"
           :                        "My Workspaces"}
          </span>
        </div>

        <div className="pp-content">
          <div className="pp-content-inner">

            {/* ── Account tab ─────────────────────── */}
            {tab === "account" && (
              <div className="pp-card" style={{ animationDelay: "0ms" }}>
                <div className="pp-card-header">
                  <div>
                    <div className="pp-card-heading">Account Details</div>
                    <div className="pp-card-desc">Your account information. Contact your administrator to update identity details.</div>
                  </div>
                </div>
                <div className="pp-fields">
                  <div className="pp-field-row">
                    <div className="pp-field">
                      <label className="pp-label">Username</label>
                      <input className="pp-input" type="text" value={user} readOnly />
                    </div>
                    <div className="pp-field">
                      <label className="pp-label">Role</label>
                      <input className="pp-input" type="text" value={roleText} readOnly />
                    </div>
                  </div>
                  <div className="pp-field">
                    <label className="pp-label">Email Address</label>
                    <input className="pp-input" type="email" value={email} readOnly />
                  </div>
                </div>
              </div>
            )}

            {/* ── Security tab ────────────────────── */}
            {tab === "security" && (
              <>
                <div className="pp-card" style={{ animationDelay: "0ms" }}>
                  <div className="pp-card-header">
                    <div>
                      <div className="pp-card-heading">Change Password</div>
                      <div className="pp-card-desc">Choose a strong password at least 8 characters long. You'll be prompted to sign in again.</div>
                    </div>
                  </div>
                  <div className="pp-fields">
                    <div className="pp-field">
                      <label className="pp-label">Current Password</label>
                      <input
                        className="pp-input"
                        type="password"
                        name="current"
                        value={pwForm.current}
                        onChange={handlePasswordChange}
                        placeholder="Enter your current password"
                      />
                    </div>
                    <div className="pp-field">
                      <label className="pp-label">New Password</label>
                      <input
                        className="pp-input"
                        type="password"
                        name="next"
                        value={pwForm.next}
                        onChange={handlePasswordChange}
                        placeholder="Min. 8 characters"
                      />
                    </div>
                  </div>
                  <StatusMsg />
                  <button className="pp-btn-primary" onClick={savePassword}>
                    <Lock size={14} /> Update Password
                  </button>
                </div>

                {/* Danger zone */}
                <div className="pp-card danger-zone" style={{ animationDelay: "60ms" }}>
                  <div className="pp-card-header">
                    <div>
                      <div className="pp-card-heading">Danger Zone</div>
                      <div className="pp-card-desc">Irreversible and destructive actions. Please be certain before proceeding.</div>
                    </div>
                    <Shield size={20} color="#dc2626" style={{ marginTop: 4, flexShrink: 0 }} />
                  </div>
                  <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                    If you want to close your account or revoke your own access, please contact your administrator.
                  </p>
                </div>
              </>
            )}

            {/* ── Workspaces tab ──────────────────── */}
            {tab === "workspaces" && (
              <div className="pp-card" style={{ animationDelay: "0ms" }}>
                <div className="pp-card-header">
                  <div>
                    <div className="pp-card-heading">My Workspaces</div>
                    <div className="pp-card-desc">Power BI workspaces your account currently has access to.</div>
                  </div>
                </div>
                {workspaces.length > 0 ? (
                  <div className="pp-ws-grid">
                    {workspaces.map((ws) => (
                      <div key={ws.id} className="pp-ws-item">
                        <div className="pp-ws-icon">
                          <LayoutDashboard size={15} color="var(--indigo)" />
                        </div>
                        {ws.name}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-muted)", fontSize: 14 }}>
                    No workspaces assigned to your account yet.
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
