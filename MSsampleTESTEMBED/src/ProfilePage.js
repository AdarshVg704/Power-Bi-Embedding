import React, { useState, useEffect } from "react";
import { ChevronLeft, Lock, Mail, User as UserIcon, Briefcase } from "lucide-react";
import "./ProfilePage.css";

const ProfilePage = ({ user = "User", workspaces, onBack }) => {
  const [formData, setFormData] = useState({
    username: user || "User",
    email: `${user.toLowerCase()}@company.com`,
    currentPassword: "",
    newPassword: "",
  });

  const [message, setMessage] = useState("");

  useEffect(() => {
    setFormData((prevData) => ({
      ...prevData,
      username: user || "User",
      email: `${(user || "User").toLowerCase()}@company.com`,
    }));
  }, [user]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const savePasswordChange = async () => {
    if (!formData.currentPassword || !formData.newPassword) {
      setMessage("Please fill in both password fields.");
      return;
    }

    try {
      const response = await fetch("http://localhost:3000/api/resetPassword", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formData.username,
          currentPassword: formData.currentPassword,
          newPassword: formData.newPassword,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setMessage("Password updated successfully!");
        setFormData({ ...formData, currentPassword: "", newPassword: "" });
      } else {
        setMessage(data.message || "Password update failed.");
      }
    } catch (error) {
      console.error("Error updating password:", error);
      setMessage("An error occurred while updating the password.");
    }
  };

  return (
    <div className="profile-page">
      <div className="profile-header">
        <div className="profile-info">
          <h3>{formData.username}</h3>
          <p>{formData.email}</p>
        </div>
      </div>

      <div className="sidebar">
        <button className="back-button" onClick={onBack}>
          <ChevronLeft size={20} /> Back to Dashboard
        </button>
      </div>

      <div className="main-content">
        <div className="profile-layout">
          <div className="account-section">
            <h2>Account Information</h2>
            <p className="section-description">Manage your account settings and personal information</p>

            <div className="input-group">
              <div className="profile-field">
                <UserIcon size={18} />
                <input type="text" value={formData.username} readOnly />
              </div>

              <div className="profile-field">
                <Mail size={18} />
                <input type="email" value={formData.email} readOnly />
              </div>
            </div>
          </div>

          <div className="security-section">
            <h2>Security Settings</h2>
            <p className="section-description">Update your password and security preferences</p>

            <div className="input-group">
              <div className="profile-field">
                <Lock size={18} />
                <input
                  type="password"
                  name="currentPassword"
                  value={formData.currentPassword}
                  onChange={handleChange}
                  placeholder="Current Password"
                />
              </div>

              <div className="profile-field">
                <Lock size={18} />
                <input
                  type="password"
                  name="newPassword"
                  value={formData.newPassword}
                  onChange={handleChange}
                  placeholder="New Password"
                />
              </div>
            </div>

            {message && <p className="status-message">{message}</p>}
          </div>
        </div>

        <div className="action-buttons">
          <button className="save-button" onClick={savePasswordChange}>
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
