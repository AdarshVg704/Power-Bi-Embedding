// src/Login.js — World-class split-screen login
import React, { useState } from "react";
import { Lock, User, BarChart3, TrendingUp, Shield, Zap, AlertCircle } from "lucide-react";
import "./login.css";

const BASE_URL = "http://localhost:3000";

export default function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const response = await fetch(`${BASE_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (data.success) {
        onLoginSuccess(data);
      } else {
        setError(data.message || "Invalid credentials. Please try again.");
      }
    } catch {
      setError("Could not connect to server. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* ── Brand Panel ─── */}
      <div className="login-brand">
        <div className="login-brand-mesh">
          <div className="login-brand-orb-3" />
        </div>
        <div className="login-brand-grid" />

        <div className="login-brand-content">
          <div className="login-brand-logo">
            <div className="login-brand-logo-mark">
              <BarChart3 size={22} color="#fff" strokeWidth={2.5} />
            </div>
            <span className="login-brand-logo-name">BI Analytics Portal</span>
          </div>

          <h1>
            Insights that<br />
            <span className="gradient-text">drive decisions.</span>
          </h1>
          <p className="login-brand-tagline">
            Embed, manage, and share Power BI reports securely across your entire organization — no complexity, just clarity.
          </p>

          <div className="login-badges">
            <div className="login-badge">
              <div className="login-badge-icon">
                <TrendingUp size={16} color="var(--indigo-light)" />
              </div>
              <div className="login-badge-text">
                <strong>Real-time interactive reports</strong>
                <span>Live data, always up-to-date</span>
              </div>
            </div>
            <div className="login-badge">
              <div className="login-badge-icon">
                <Shield size={16} color="var(--indigo-light)" />
              </div>
              <div className="login-badge-text">
                <strong>Role-based access control</strong>
                <span>Granular permissions per user & workspace</span>
              </div>
            </div>
            <div className="login-badge">
              <div className="login-badge-icon">
                <Zap size={16} color="var(--indigo-light)" />
              </div>
              <div className="login-badge-text">
                <strong>Service Principal auth</strong>
                <span>Enterprise-grade Azure AD integration</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Form Panel ─── */}
      <div className="login-form-panel">
        <div className="login-card">
          <div className="login-logo-mark">
            <BarChart3 size={26} color="#fff" strokeWidth={2.5} />
          </div>

          <div className="login-card-header">
            <h2>Welcome back</h2>
            <p>Enter your credentials to access your dashboard</p>
          </div>

          <form onSubmit={handleLogin} className="login-form">
            <div className="login-input-group">
              <label className="login-label" htmlFor="login-username">Username</label>
              <div className="login-input-wrap">
                <User className="login-input-icon" size={17} strokeWidth={2} />
                <input
                  id="login-username"
                  className="login-input"
                  type="text"
                  placeholder="you@company.com"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isLoading}
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            <div className="login-input-group">
              <label className="login-label" htmlFor="login-password">Password</label>
              <div className="login-input-wrap">
                <Lock className="login-input-icon" size={17} strokeWidth={2} />
                <input
                  id="login-password"
                  className="login-input"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  autoComplete="current-password"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="login-error">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                {error}
              </div>
            )}

            <button type="submit" className="login-submit-btn" disabled={isLoading}>
              {isLoading && <span className="login-spinner" />}
              {isLoading ? "Signing in…" : "Sign in to your account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}