import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Lock, CheckCircle } from "lucide-react";
import "./ResetPassword.css";

const ResetPassword = () => {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const queryParams = new URLSearchParams(location.search);
    const email = queryParams.get("email");
    const tempPassword = queryParams.get("tempPassword");
    
    if (!email || !tempPassword) {
      setError("Invalid reset link");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    try {
      const response = await fetch("/api/resetPassword", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: email,
          currentPassword: tempPassword,
          newPassword
        })
      });

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.message || "Password reset failed");
      }

      setSuccess(true);
      setTimeout(() => navigate("/login"), 2000);
    } catch (error) {
      setError(error.message);
    }
  };

  return (
    <div className="reset-password-container">
      <div className="reset-password-card">
        <div className="reset-header">
          <h2>Reset Your Password</h2>
          <p>Please enter your new password</p>
        </div>

        {success ? (
          <div className="success-message">
            <CheckCircle size={48} className="success-icon" />
            <p>Password updated successfully!</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="reset-form">
            <div className="input-group">
              <Lock className="input-icon" size={20} />
              <input
                type="password"
                placeholder="New Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="input-group">
              <Lock className="input-icon" size={20} />
              <input
                type="password"
                placeholder="Confirm New Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            {error && <div className="error-message">{error}</div>}
            <button type="submit" className="reset-button">
              Reset Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
