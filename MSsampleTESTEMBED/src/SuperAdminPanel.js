// SuperAdminPanel.js
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./SuperAdminPanel.css";

const SuperAdminPanel = ({ user }) => {
  const navigate = useNavigate();

  // Toggle between "creation" and "management" sections
  const [activeSection, setActiveSection] = useState("creation");
  const [message, setMessage] = useState("");

  // Updated state for creating a new client admin that now includes first name, last name, management username
  const [clientAdminData, setClientAdminData] = useState({
    fname: "",
    lname: "",
    managementUsername: "",
    clientAdminDomain: "",
    newClientAdminTempPassword: "",
  });

  // List of managed client admins fetched from the backend
  const [clientAdmins, setClientAdmins] = useState([]);

  // Fetch client admins on mount for super admin
  useEffect(() => {
    if (user.role === "super_admin") {
      fetchClientAdmins();
    }
  }, [user.role]);

  const fetchClientAdmins = async () => {
    try {
      const response = await fetch("http://localhost:3000/admin/getClientAdmins");
      const data = await response.json();
      if (data.success) {
        setClientAdmins(data.clientAdmins);
      }
    } catch (error) {
      console.error("Error fetching client admins:", error);
    }
  };

  // Handle changes in the creation form
  const handleClientAdminChange = (e) => {
    setClientAdminData({
      ...clientAdminData,
      [e.target.name]: e.target.value,
    });
  };

  // Validate the domain 
  const isValidDomain = (domain) => /^[a-zA-Z0-9.-]+\.com$/i.test(domain.trim());

  // Submit the creation form
  const submitClientAdmin = async (e) => {
    e.preventDefault();
    setMessage("");
    if (!isValidDomain(clientAdminData.clientAdminDomain)) {
      setMessage("Enter a valid domain name");
      return;
    }

    // Compute email using first and last names
    const email =
      clientAdminData.fname.trim().toLowerCase() +
      "." +
      clientAdminData.lname.trim().toLowerCase() +
      "@" +
      clientAdminData.clientAdminDomain.trim().toLowerCase();

    // Retrieve the management username from the form
    const managementUsername = clientAdminData.managementUsername.trim();

    try {
      const response = await fetch("http://localhost:3000/admin/createClientAdmin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          // Use the computed email as the login username
          newClientAdminUsername: email,
          // Send the separate management username
          managementUsername: managementUsername,
          newClientAdminTempPassword: clientAdminData.newClientAdminTempPassword,
        }),
      });
      const data = await response.json();
      setMessage(data.message);
      fetchClientAdmins();
    } catch (error) {
      console.error("Error creating client admin:", error);
      setMessage("Error creating client admin account.");
    }
  };

  // Updated display name function: if a management_username exists, use it; otherwise use the email's local part
  const getDisplayName = (admin) =>
    admin.management_username ? admin.management_username : admin.username.split("@")[0];

  const formatDate = (dateString) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString();
  };

  // Toggle a user's active/inactive status (unchanged)
  const handleToggleUser = async (userId) => {
    try {
      const response = await fetch("http://localhost:3000/admin/toggleUserStatus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          userId: userId,
        }),
      });
      const data = await response.json();
      if (data.success) {
        setMessage(data.message);
        fetchClientAdmins();
      } else {
        setMessage(data.message);
      }
    } catch (error) {
      console.error("Error toggling user status:", error);
      setMessage("Error updating user access status.");
    }
  };

  return (
    <div className="sa-layout">
      {/* Left Sidebar */}
      <aside className="sa-sidebar">
        <div className="sa-sidebar-header">Admin Panel</div>
        <ul className="sa-nav-list">
          <li
            className={activeSection === "creation" ? "active" : ""}
            onClick={() => setActiveSection("creation")}
          >
            Client Admin Creation
          </li>
          <li
            className={activeSection === "management" ? "active" : ""}
            onClick={() => setActiveSection("management")}
          >
            Management
          </li>
        </ul>
      </aside>

      {/* Main Content */}
      <main className="sa-main-content">
        {/* TOP ROW: Right-Aligned Actions Only */}
        <div className="sa-top-row">
          <div className="sa-top-right">
            <button className="sa-back-dashboard" onClick={() => navigate("/")}>
              Back to Dashboard
            </button>
            <div className="sa-profile-info" onClick={() => navigate("/profile")}>
              <div className="sa-profile-avatar">
                {user.username ? user.username.charAt(0).toUpperCase() : "U"}
              </div>
              <span className="sa-profile-name">{user.username}</span>
              <span className="sa-profile-arrow">&gt;</span>
            </div>
          </div>
        </div>

        {/* Content Sections */}
        {activeSection === "creation" && (
          <div className="sa-section-content">
            <h2>Create a New Client Admin</h2>
            <form onSubmit={submitClientAdmin} className="sa-form">
              <div className="sa-form-group">
                <label>First Name:</label>
                <input
                  type="text"
                  name="fname"
                  value={clientAdminData.fname}
                  onChange={handleClientAdminChange}
                  required
                />
              </div>
              <div className="sa-form-group">
                <label>Last Name:</label>
                <input
                  type="text"
                  name="lname"
                  value={clientAdminData.lname}
                  onChange={handleClientAdminChange}
                  required
                />
              </div>
              <div className="sa-form-group">
                <label>Management Username:</label>
                <input
                  type="text"
                  name="managementUsername"
                  value={clientAdminData.managementUsername}
                  onChange={handleClientAdminChange}
                  required
                />
              </div>
              <div className="sa-form-group">
                <label>Domain Name:</label>
                <input
                  type="text"
                  name="clientAdminDomain"
                  value={clientAdminData.clientAdminDomain}
                  onChange={handleClientAdminChange}
                  placeholder="example.com"
                  required
                />
              </div>
              <div className="sa-form-group">
                <label>Temporary Password:</label>
                <input
                  type="password"
                  name="newClientAdminTempPassword"
                  value={clientAdminData.newClientAdminTempPassword}
                  onChange={handleClientAdminChange}
                  required
                />
              </div>
              <button type="submit" className="sa-create-button">
                Create Client Admin
              </button>
            </form>
          </div>
        )}

        {activeSection === "management" && (
          <div className="sa-section-content">
            <h2>User Management</h2>
            <div className="sa-admin-table-container">
              <table className="sa-admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Created On</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {clientAdmins.map((admin) => (
                    <React.Fragment key={admin.id}>
                      <tr>
                        <td>
                          <span
                            className={`sa-status-indicator ${
                              admin.is_active ? "sa-status-active" : "sa-status-inactive"
                            }`}
                          ></span>
                          {getDisplayName(admin)}
                        </td>
                        <td>{admin.username}</td>
                        <td>{formatDate(admin.created_date)}</td>
                        <td>
                          <button
                            className="sa-revoke-button"
                            onClick={() => handleToggleUser(admin.id)}
                          >
                            {admin.is_active ? "Revoke Access" : "Grant Access"}
                          </button>
                        </td>
                      </tr>
                      {admin.users &&
                        admin.users.map((usr) => (
                          <tr key={usr.id} className="sub-user-row">
                            <td>
                              <span
                                className={`sa-status-indicator ${
                                  usr.is_active ? "sa-status-active" : "sa-status-inactive"
                                }`}
                              ></span>
                              {usr.username.split("@")[0]}
                            </td>
                            <td>{usr.username}</td>
                            <td>{formatDate(usr.created_date)}</td>
                            <td>
                              <button
                                className="sa-revoke-button"
                                onClick={() => handleToggleUser(usr.id)}
                              >
                                {usr.is_active ? "Revoke Access" : "Grant Access"}
                              </button>
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {message && <div className="sa-status-message">{message}</div>}
      </main>
    </div>
  );
};

export default SuperAdminPanel;
