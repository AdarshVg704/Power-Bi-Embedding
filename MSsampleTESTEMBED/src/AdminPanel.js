import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Select from "react-select";

import "./SuperAdminPanel.css";
import "./AdminPanel.css";

const BASE_URL = "http://localhost:3000";

const AdminPanel = ({ user, workspaces, fetchWorkspaces }) => {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("credentials");
  const [message, setMessage] = useState("");
  const [clientAdminData, setClientAdminData] = useState({
    newClientAdminUsername: "",
    clientAdminDomain: "",
    newClientAdminTempPassword: "",
  });
  const [userData, setUserData] = useState({
    newUserFirstName: "",
    newUserLastName: "",
    newUserManagementUsername: "",
    newUserPassword: "",
  });
  const [credData, setCredData] = useState({
    tenantId: "",
    clientId: "",
    clientSecret: "",
  });
  const [storedCreds, setStoredCreds] = useState(null);
  const [isEditingCreds, setIsEditingCreds] = useState(false);
  const [clientUsers, setClientUsers] = useState([]);
  const [assignData, setAssignData] = useState({
    targetUserId: null,
    targetUserEmail: "",
    originalWorkspaces: [],
    originalReports: [],
    selectedWorkspaces: [],
    selectedReports: [],
  });
  const [loadingUserAccess, setLoadingUserAccess] = useState(false);
  const [workspaceForm, setWorkspaceForm] = useState({
    workspaceId: "",
    workspaceName: "",
  });
  const [reportForm, setReportForm] = useState({
    reportId: "",
    reportName: "",
    workspaceName: "",
  });
  const [addTab, setAddTab] = useState("workspace");
  const [clientAdmins, setClientAdmins] = useState([]);

  const fetchClientUsers = async () => {
    try {
      const res = await fetch(
        `${BASE_URL}/admin/getClientUsers?adminUsername=${user.username}`
      );
      const data = await res.json();
      if (data.success) {
        setClientUsers(data.users);
      }
    } catch (e) {
      console.error("Error fetching client users:", e);
    }
  };

  useEffect(() => {
    if (user.role === "client_admin" && activeSection === "access") {
      fetchClientUsers();
      setAssignData({
        targetUserId: null,
        targetUserEmail: "",
        originalWorkspaces: [],
        originalReports: [],
        selectedWorkspaces: [],
        selectedReports: [],
      });
    }
  }, [activeSection, user.username]);

  const applyChanges = async () => {
    const {
      targetUserEmail,
      originalWorkspaces,
      originalReports,
      selectedWorkspaces,
      selectedReports,
    } = assignData;

    if (!assignData.targetUserId || !targetUserEmail) {
      setMessage("Please select a user.");
      return;
    }

    const origWs = originalWorkspaces;
    const origRp = originalReports;
    const currWs = selectedWorkspaces;
    const currRp = selectedReports;

    const revokedWorkspaces = origWs.filter((ws) => !currWs.includes(ws));
    const grantedWorkspaces = currWs.filter((ws) => !origWs.includes(ws));

    const reportsFromRevokedWs = revokedWorkspaces.flatMap((wsId) => {
      const wsObj = workspaces.find((w) => w.id === wsId);
      return wsObj ? wsObj.reports.map((r) => r.id) : [];
    });
    const individuallyRemovedReports = origRp.filter(
      (rpt) => !currRp.includes(rpt)
    );
    const revokedReports = Array.from(
      new Set([...reportsFromRevokedWs, ...individuallyRemovedReports])
    );

    let grantedReports = currRp.filter((rpt) => !origRp.includes(rpt));
    grantedWorkspaces.forEach((wsId) => {
      const wsObj = workspaces.find((w) => w.id === wsId);
      if (wsObj) {
        const selectedFromThisWs = currRp.filter((rptId) =>
          wsObj.reports.some((r) => r.id === rptId)
        );
        if (selectedFromThisWs.length === 0) {
          wsObj.reports.forEach((r) => {
            if (!grantedReports.includes(r.id)) {
              grantedReports.push(r.id);
            }
          });
        }
      }
    });

    try {
      setMessage("Applying changes...");
      await fetch(`${BASE_URL}/admin/revokeAccess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          targetUserUsername: targetUserEmail,
          workspaceIds: revokedWorkspaces,
          reportIds: revokedReports,
        }),
      });
      await fetch(`${BASE_URL}/admin/assignAccess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          targetUserUsername: targetUserEmail,
          workspaceIds: grantedWorkspaces,
          reportIds: grantedReports,
        }),
      });
      setMessage("Access updated successfully.");
      setAssignData((prev) => ({
        ...prev,
        originalWorkspaces: [...currWs],
        originalReports: [...currRp],
      }));
    } catch (err) {
      console.error(err);
      setMessage("Failed to apply changes.");
    }
  };

  const reportOptions = (workspaces || [])
    .filter((ws) => assignData.selectedWorkspaces.includes(ws.id))
    .flatMap((ws) =>
      ws.reports.map((r) => ({
        value: r.id,
        label: `${ws.name} — ${r.name}`,
      }))
    );

  const fetchClientAdmins = async () => {
    try {
      const res = await fetch(`${BASE_URL}/admin/getClientAdmins`);
      const data = await res.json();
      if (data.success) setClientAdmins(data.clientAdmins);
    } catch (err) {
      console.error("Error fetching client admins:", err);
    }
  };

  useEffect(() => {
    if (user.role === "super_admin") fetchClientAdmins();
  }, [user.role]);

  const clientAdminDomain =
    user.role === "client_admin" ? user.username.split("@")[1] : "";

  const handleWorkspaceFormChange = (e) =>
    setWorkspaceForm({ ...workspaceForm, [e.target.name]: e.target.value });
  const handleReportFormChange = (e) =>
    setReportForm({ ...reportForm, [e.target.name]: e.target.value });

  const handleDeleteWorkspace = async (workspaceId) => {
    try {
      setMessage("");
      const res = await fetch(`${BASE_URL}/admin/deleteWorkspace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          workspaceId,
        }),
      });
      const data = await res.json();
      setMessage(data.message || "Workspace deleted.");
      if (fetchWorkspaces) await fetchWorkspaces(); // Refresh workspaces if callback provided
    } catch (err) {
      console.error(err);
      setMessage("Error deleting workspace.");
    }
  };

  const handleDeleteReport = async (reportId) => {
    try {
      setMessage("");
      const res = await fetch(`${BASE_URL}/admin/deleteReport`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          reportId,
        }),
      });
      const data = await res.json();
      setMessage(data.message || "Report deleted.");
      if (fetchWorkspaces) await fetchWorkspaces(); // Refresh workspaces if callback provided
    } catch (err) {
      console.error(err);
      setMessage("Error deleting report.");
    }
  };

  useEffect(() => {
    if (user.role === "client_admin") {
      fetch(`${BASE_URL}/admin/getCredentials?adminUsername=${user.username}`)
        .then((r) => r.json())
        .then((data) => {
          if (data.success && data.credentials) {
            setStoredCreds(data.credentials);
            setCredData({
              tenantId: data.credentials.tenant_id,
              clientId: data.credentials.client_id,
              clientSecret: data.credentials.client_secret,
            });
          }
        })
        .catch(() => {});
    }
  }, [user.username]);

  const handleToggleUser = async (userId) => {
    try {
      const res = await fetch(`${BASE_URL}/admin/toggleUserStatus`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUsername: user.username, userId }),
      });
      const data = await res.json();
      setMessage(data.message);
      fetchClientAdmins();
    } catch {
      setMessage("Error updating user status.");
    }
  };

  const handleClientAdminChange = (e) =>
    setClientAdminData({ ...clientAdminData, [e.target.name]: e.target.value });
  const isValidDomain = (d) => /^[a-zA-Z0-9.-]+\.com$/i.test(d.trim());
  const submitClientAdmin = async (e) => {
    e.preventDefault();
    setMessage("");
    if (!isValidDomain(clientAdminData.clientAdminDomain)) {
      setMessage("Enter a valid domain name");
      return;
    }
    const finalUsername =
      clientAdminData.newClientAdminUsername.trim().toLowerCase() +
      "@" +
      clientAdminData.clientAdminDomain.trim().toLowerCase();
    try {
      const res = await fetch(`${BASE_URL}/admin/createClientAdmin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          newClientAdminUsername: finalUsername,
          managementUsername: clientAdminData.newClientAdminUsername.trim(),
          newClientAdminTempPassword:
            clientAdminData.newClientAdminTempPassword,
        }),
      });
      const data = await res.json();
      setMessage(data.message);
      fetchClientAdmins();
    } catch {
      setMessage("Error creating client admin.");
    }
  };

  const handleUserChange = (e) =>
    setUserData({ ...userData, [e.target.name]: e.target.value });
  const submitUserAccount = async (e) => {
    e.preventDefault();
    setMessage("");
    const localPart = `${userData.newUserFirstName
      .trim()
      .toLowerCase()}.${userData.newUserLastName.trim().toLowerCase()}`;
    const finalUsername = `${localPart}@${clientAdminDomain.trim().toLowerCase()}`;
    try {
      const res = await fetch(`${BASE_URL}/admin/createUserAccount`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          newUserUsername: finalUsername,
          newUserPassword: userData.newUserPassword,
        }),
      });
      const data = await res.json();
      setMessage(data.message);
    } catch {
      setMessage("Error creating user.");
    }
  };

  const handleCredChange = (e) =>
    setCredData({ ...credData, [e.target.name]: e.target.value });
  const submitCredentials = async (e) => {
    e.preventDefault();
    setMessage("");
    try {
      const res = await fetch(
        `${BASE_URL}/admin/validateAndStoreCredentials`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            adminUsername: user.username,
            tenant_id: credData.tenantId,
            client_id: credData.clientId,
            client_secret: credData.clientSecret,
          }),
        }
      );
      const data = await res.json();
      setMessage(data.message);
      if (data.success) {
        setStoredCreds({
          tenant_id: credData.tenantId,
          client_id: credData.clientId,
          client_secret: credData.clientSecret,
        });
        setIsEditingCreds(false);
      }
    } catch {
      setMessage("Error validating credentials.");
    }
  };

  const submitWorkspace = async (e) => {
    e.preventDefault();
    setMessage("");
    try {
      const res = await fetch(`${BASE_URL}/admin/addWorkspace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          workspaceId: workspaceForm.workspaceId.trim(),
          workspaceName: workspaceForm.workspaceName.trim(),
        }),
      });
      const data = await res.json();
      setMessage(data.message || "Workspace added.");
      setWorkspaceForm({ workspaceId: "", workspaceName: "" });
      if (fetchWorkspaces) await fetchWorkspaces(); // Refresh workspaces if callback provided
    } catch {
      setMessage("Error adding workspace.");
    }
  };

  const submitReport = async (e) => {
    e.preventDefault();
    setMessage("");
    const ws = (workspaces || []).find(
      (w) => w.name === reportForm.workspaceName
    );
    if (!ws) {
      setMessage("Please select a valid workspace.");
      return;
    }

    try {
      const res = await fetch(`${BASE_URL}/admin/addReport`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUsername: user.username,
          reportId: reportForm.reportId.trim(),
          reportName: reportForm.reportName.trim(),
          workspaceId: ws.id,
        }),
      });
      const data = await res.json();
      setMessage(data.message || "Report added.");
      setReportForm({ reportId: "", reportName: "", workspaceName: "" });
      if (fetchWorkspaces) await fetchWorkspaces(); // Refresh workspaces if callback provided
    } catch {
      setMessage("Error adding report.");
    }
  };

  if (user.role === "client_admin") {
    return (
      <div className="sa-layout">
        <aside className="sa-sidebar">
          <div className="sa-sidebar-header">Admin Panel</div>
          <ul className="sa-nav-list">
            <li
              className={activeSection === "credentials" ? "active" : ""}
              onClick={() => setActiveSection("credentials")}
            >
              Service Principal Creds
            </li>
            <li
              className={activeSection === "add" ? "active" : ""}
              onClick={() => setActiveSection("add")}
            >
              Add WS & Reports
            </li>
            <li
              className={activeSection === "create" ? "active" : ""}
              onClick={() => setActiveSection("create")}
            >
              Create User
            </li>
            <li
              className={activeSection === "access" ? "active" : ""}
              onClick={() => setActiveSection("access")}
            >
              Manage Access
            </li>
          </ul>
        </aside>

        <main className="sa-main-content">
          <div className="sa-top-row">
            <div className="sa-top-right">
              <button
                className="sa-back-dashboard"
                onClick={() => navigate("/")}
              >
                Back to Dashboard
              </button>
              <div
                className="sa-profile-info"
                onClick={() => navigate("/profile")}
              >
                <div className="sa-profile-avatar">
                  {user.username.charAt(0).toUpperCase()}
                </div>
                <span className="sa-profile-name">{user.username}</span>
                <span className="sa-profile-arrow">&gt;</span>
              </div>
            </div>
          </div>

          {activeSection === "credentials" && (
            <div className="sa-section-content">
              <h2>Service Principal Credentials</h2>
              {storedCreds && !isEditingCreds ? (
                <div>
                  <p>
                    <strong>Tenant ID:</strong> {storedCreds.tenant_id}
                  </p>
                  <p>
                    <strong>Client ID:</strong> {storedCreds.client_id}
                  </p>
                  <button
                    className="sa-create-button"
                    onClick={() => setIsEditingCreds(true)}
                  >
                    Edit
                  </button>
                </div>
              ) : (
                <form onSubmit={submitCredentials} className="sa-form">
                  <div className="sa-form-group">
                    <label>Tenant ID:</label>
                    <input
                      type="text"
                      name="tenantId"
                      value={credData.tenantId}
                      onChange={handleCredChange}
                      required
                    />
                  </div>
                  <div className="sa-form-group">
                    <label>Client ID:</label>
                    <input
                      type="text"
                      name="clientId"
                      value={credData.clientId}
                      onChange={handleCredChange}
                      required
                    />
                  </div>
                  <div className="sa-form-group">
                    <label>Client Secret:</label>
                    <input
                      type="text"
                      name="clientSecret"
                      value={credData.clientSecret}
                      onChange={handleCredChange}
                      required
                    />
                  </div>
                  <div className="sa-button-group">
                    <button type="submit" className="sa-create-button">
                      Verify & Store
                    </button>
                    {storedCreds && (
                      <button
                        type="button"
                        className="sa-create-button"
                        onClick={() => {
                          setIsEditingCreds(false);
                          setMessage("");
                        }}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {activeSection === "create" && (
            <div className="sa-section-content">
              <h2>Create User Account</h2>
              <form onSubmit={submitUserAccount} className="sa-form">
                <div className="sa-form-group">
                  <label>First Name:</label>
                  <input
                    type="text"
                    name="newUserFirstName"
                    value={userData.newUserFirstName}
                    onChange={handleUserChange}
                    required
                  />
                </div>
                <div className="sa-form-group">
                  <label>Last Name:</label>
                  <input
                    type="text"
                    name="newUserLastName"
                    value={userData.newUserLastName}
                    onChange={handleUserChange}
                    required
                  />
                </div>
                <div className="sa-form-group">
                  <label>Management Username:</label>
                  <input
                    type="text"
                    name="newUserManagementUsername"
                    value={userData.newUserManagementUsername}
                    onChange={handleUserChange}
                    placeholder="e.g. john.doe"
                    required
                  />
                </div>
                <div className="sa-form-group">
                  <label>Domain:</label>
                  <input type="text" value={clientAdminDomain} disabled />
                </div>
                <div className="sa-form-group">
                  <label>Temporary Password:</label>
                  <input
                    type="password"
                    name="newUserPassword"
                    value={userData.newUserPassword}
                    onChange={handleUserChange}
                    required
                  />
                </div>
                <button type="submit" className="sa-create-button">
                  Create User
                </button>
              </form>
            </div>
          )}

          {activeSection === "access" && (
            <div className="sa-section-content">
              <h2>Manage Access</h2>
              <div className="sa-form-group">
                <label>User Email:</label>
                <Select
                  options={clientUsers.map((u) => ({
                    value: u.id,
                    label: u.username,
                  }))}
                  value={
                    assignData.targetUserId
                      ? {
                          value: assignData.targetUserId,
                          label: assignData.targetUserEmail,
                        }
                      : null
                  }
                  onChange={async (opt) => {
                    if (!opt) return;
                    setLoadingUserAccess(true);
                    const userId = opt.value;
                    const username = opt.label;
                    try {
                      const res = await fetch(
                        `${BASE_URL}/admin/getUserAccess?adminUsername=${user.username}&targetUserId=${userId}`
                      );
                      const data = await res.json();
                      if (data.success) {
                        setAssignData({
                          targetUserId: userId,
                          targetUserEmail: username,
                          originalWorkspaces: data.workspaceIds,
                          originalReports: data.reportIds,
                          selectedWorkspaces: data.workspaceIds,
                          selectedReports: data.reportIds,
                        });
                      }
                    } catch (e) {
                      console.error("Error fetching user access:", e);
                    } finally {
                      setLoadingUserAccess(false);
                    }
                  }}
                  placeholder="Select a user..."
                />
              </div>

              {loadingUserAccess ? (
                <p>Loading user access...</p>
              ) : (
                <>
                  <div className="sa-form-group">
                    <label>Workspaces:</label>
                    <Select
                      isMulti
                      options={workspaces.map((ws) => ({
                        value: ws.id,
                        label: ws.name,
                      }))}
                      value={assignData.selectedWorkspaces.map((wsId) => {
                        const ws = workspaces.find((w) => w.id === wsId);
                        return ws ? { value: wsId, label: ws.name } : null;
                      }).filter(Boolean)}
                      onChange={(opts) => {
                        const newWsIds = opts.map((o) => o.value);
                        setAssignData((prev) => {
                          const removed = prev.selectedWorkspaces.filter(
                            (id) => !newWsIds.includes(id)
                          );
                          const updatedReports = prev.selectedReports.filter(
                            (rptId) => {
                              const parent = workspaces.find((w) =>
                                w.reports.some((r) => r.id === rptId)
                              );
                              return parent ? !removed.includes(parent.id) : true;
                            }
                          );
                          return {
                            ...prev,
                            selectedWorkspaces: newWsIds,
                            selectedReports: updatedReports,
                          };
                        });
                      }}
                      placeholder="Select workspace(s)..."
                    />
                  </div>

                  <div className="sa-form-group">
                    <label>Reports:</label>
                    <Select
                      isMulti
                      options={reportOptions}
                      value={assignData.selectedReports.map((rptId) => {
                        const opt = reportOptions.find((o) => o.value === rptId);
                        return opt || null;
                      }).filter(Boolean)}
                      onChange={(opts) =>
                        setAssignData((prev) => ({
                          ...prev,
                          selectedReports: opts.map((o) => o.value),
                        }))
                      }
                      placeholder="Select reports (optional)..."
                    />
                  </div>

                  <div className="sa-button-group">
                    <button
                      type="button"
                      className="sa-create-button"
                      onClick={applyChanges}
                    >
                      Apply Changes
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeSection === "add" && (
            <div className="sa-section-content">
              <h2>Add Workspace & Report</h2>
              <div className="sa-add-tabs">
                <button
                  className={`sa-add-tab ${
                    addTab === "workspace" ? "active" : ""
                  }`}
                  onClick={() => setAddTab("workspace")}
                >
                  Workspace
                </button>
                <button
                  className={`sa-add-tab ${addTab === "report" ? "active" : ""}`}
                  onClick={() => setAddTab("report")}
                >
                  Report
                </button>
              </div>

              {addTab === "workspace" ? (
                <>
                  <form onSubmit={submitWorkspace} className="sa-form">
                    <div className="sa-form-group">
                      <label>Workspace ID:</label>
                      <input
                        type="text"
                        name="workspaceId"
                        value={workspaceForm.workspaceId}
                        onChange={handleWorkspaceFormChange}
                        required
                      />
                    </div>
                    <div className="sa-form-group">
                      <label>Workspace Name:</label>
                      <input
                        type="text"
                        name="workspaceName"
                        value={workspaceForm.workspaceName}
                        onChange={handleWorkspaceFormChange}
                        required
                      />
                    </div>
                    <button type="submit" className="sa-create-button">
                      Create Workspace
                    </button>
                  </form>

                  <div className="sa-admin-table-container" style={{ marginTop: "1.5rem" }}>
                    <table className="sa-admin-table">
                      <thead>
                        <tr>
                          <th>Workspace Name</th>
                          <th>Workspace ID</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {workspaces?.map((ws) => (
                          <tr key={ws.id}>
                            <td>{ws.name}</td>
                            <td>{ws.id}</td>
                            <td>
                              <button
                                className="sa-delete-button"
                                onClick={() => handleDeleteWorkspace(ws.id)}
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <>
                  <form onSubmit={submitReport} className="sa-form">
                    <div className="sa-form-group">
                      <label>Report ID:</label>
                      <input
                        type="text"
                        name="reportId"
                        value={reportForm.reportId}
                        onChange={handleReportFormChange}
                        required
                      />
                    </div>
                    <div className="sa-form-group">
                      <label>Report Name:</label>
                      <input
                        type="text"
                        name="reportName"
                        value={reportForm.reportName}
                        onChange={handleReportFormChange}
                        required
                      />
                    </div>
                    <div className="sa-form-group">
                      <label>Workspace Name:</label>
                      <select
                        name="workspaceName"
                        value={reportForm.workspaceName}
                        onChange={handleReportFormChange}
                        required
                      >
                        <option value="">Select a workspace</option>
                        {workspaces?.map((ws) => (
                          <option key={ws.id} value={ws.name}>
                            {ws.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button type="submit" className="sa-create-button">
                      Create Report
                    </button>
                  </form>

                  <div className="sa-admin-table-container" style={{ marginTop: "1.5rem" }}>
                    <table className="sa-admin-table">
                      <thead>
                        <tr>
                          <th>Report Name</th>
                          <th>Report ID</th>
                          <th>Workspace Name</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {workspaces?.flatMap(ws => 
                          ws.reports.map(r => ({ ...r, workspaceName: ws.name }))
                        ).map(r => (
                          <tr key={r.id}>
                            <td>{r.name}</td>
                            <td>{r.id}</td>
                            <td>{r.workspaceName}</td>
                            <td>
                              <button
                                className="sa-delete-button"
                                onClick={() => handleDeleteReport(r.id)}
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {message && <div className="sa-status-message">{message}</div>}
        </main>
      </div>
    );
  }

  return (
    <div className="admin-panel">
      <div className="admin-header">
        <h2>Admin Panel</h2>
        <button className="back-button" onClick={() => navigate("/")}>
          Back to Dashboard
        </button>
      </div>

      {user.role === "super_admin" && (
        <>
          <div className="form-section">
            <h3>Create Client Admin Account</h3>
            <form onSubmit={submitClientAdmin} className="admin-form">
              <div className="form-group">
                <label>Client Admin Name:</label>
                <input
                  type="text"
                  name="newClientAdminUsername"
                  value={clientAdminData.newClientAdminUsername}
                  onChange={handleClientAdminChange}
                  required
                />
              </div>
              <div className="form-group">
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
              <div className="form-group">
                <label>Temporary Password:</label>
                <input
                  type="password"
                  name="newClientAdminTempPassword"
                  value={clientAdminData.newClientAdminTempPassword}
                  onChange={handleClientAdminChange}
                  required
                />
              </div>
              <button type="submit" className="create-button">
                Create Client Admin
              </button>
            </form>
          </div>

          <div className="client-admin-list">
            <div className="client-admin-header">Managed Client Admins</div>
            {clientAdmins.map((admin) => (
              <div key={admin.id} className="client-admin-item">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <span
                      className={`status-indicator ${
                        admin.is_active ? "status-active" : "status-inactive"
                      }`}
                    />
                    {admin.username} ({admin.users.length} users)
                  </div>
                  <button
                    className="toggle-button"
                    onClick={() => handleToggleUser(admin.id)}
                  >
                    {admin.is_active ? "Revoke Access" : "Grant Access"}
                  </button>
                </div>
                <div className="user-list">
                  {admin.users.map((usr) => (
                    <div
                      key={usr.id}
                      className="user-item"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <div>
                        <span
                          className={`status-indicator ${
                            usr.is_active ? "status-active" : "status-inactive"
                          }`}
                        />
                        {usr.username}
                      </div>
                      <button
                        className="toggle-button"
                        onClick={() => handleToggleUser(usr.id)}
                      >
                        {usr.is_active ? "Revoke Access" : "Grant Access"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {message && <p className="status-message">{message}</p>}
    </div>
  );
};

export default AdminPanel;