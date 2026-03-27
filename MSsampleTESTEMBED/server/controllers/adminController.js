// server/controllers/adminController.js
const axios = require("axios");
const querystring = require("querystring");
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const { sendWelcomeEmail } = require("../services/emailService");
const { getAccessTokenForAdmin, fetchAllWorkspacesAndReports } = require("../services/powerbiService");

const validateAndStoreCredentials = async (req, res) => {
  const { adminUsername, tenant_id, client_id, client_secret } = req.body;
  if (!adminUsername || !tenant_id || !client_id || !client_secret)
    return res.status(400).json({ success: false, message: "Missing required fields" });
  try {
    const tokenResponse = await axios.post(
      `https://login.microsoftonline.com/${tenant_id}/oauth2/v2.0/token`,
      querystring.stringify({ client_id, client_secret, scope: "https://analysis.windows.net/powerbi/api/.default", grant_type: "client_credentials" }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );
    if (!tokenResponse.data.access_token)
      return res.status(400).json({ success: false, message: "Invalid credentials." });
    await pool.query(
      `INSERT INTO master_data.client_credentials (admin_username, tenant_id, client_id, client_secret, created_at, updated_at)
       VALUES ($1,$2,$3,$4,NOW(),NOW()) ON CONFLICT (admin_username) DO UPDATE SET tenant_id=$2, client_id=$3, client_secret=$4, updated_at=NOW()`,
      [adminUsername, tenant_id, client_id, client_secret]
    );
    res.json({ success: true, message: "Credentials stored." });
  } catch (error) {
    console.error("Error validating credentials:", error);
    res.status(400).json({ success: false, message: "Invalid credentials. Could not validate." });
  }
};

const getCredentials = async (req, res) => {
  const { adminUsername } = req.query;
  if (!adminUsername) return res.status(400).json({ success: false, message: "Missing adminUsername" });
  try {
    const result = await pool.query(
      "SELECT tenant_id, client_id, client_secret FROM master_data.client_credentials WHERE admin_username = $1",
      [adminUsername]
    );
    if (!result.rows.length) return res.json({ success: false, message: "No credentials found" });
    res.json({ success: true, credentials: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

const getWorkspaces = async (req, res) => {
  const { adminUsername } = req.query;
  if (!adminUsername) return res.status(400).json({ success: false, message: "Missing adminUsername" });
  try {
    const token = await getAccessTokenForAdmin(adminUsername);
    const workspaces = await fetchAllWorkspacesAndReports(token);
    res.json({ success: true, workspaces });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to fetch workspaces" });
  }
};

const getClientAdmins = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.id, u.username, u.management_username, u.is_active, u.created_date, u.validity_date,
        json_agg(json_build_object('id',subu.id,'username',subu.username,'is_active',subu.is_active,'created_date',subu.created_date,'validity_date',subu.validity_date))
        FILTER (WHERE subu.id IS NOT NULL) AS users
      FROM master_data.users u LEFT JOIN master_data.users subu ON subu.created_by = u.id
      WHERE u.role = 'client_admin' GROUP BY u.id`);
    res.json({ success: true, clientAdmins: result.rows.map((r) => ({ ...r, users: r.users || [] })) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch client admins" });
  }
};

const getClientUsers = async (req, res) => {
  const { adminUsername } = req.query;
  if (!adminUsername) return res.status(400).json({ success: false, message: "Missing adminUsername" });
  try {
    const a = await pool.query("SELECT id FROM master_data.users WHERE username=$1 AND role='client_admin'", [adminUsername]);
    if (!a.rows.length) return res.status(404).json({ success: false, message: "Invalid client_admin" });
    const u = await pool.query(
      "SELECT id, username FROM master_data.users WHERE created_by=$1 AND role='user' AND is_active=true",
      [a.rows[0].id]
    );
    res.json({ success: true, users: u.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

const getUserAccess = async (req, res) => {
  const { adminUsername, targetUserId } = req.query;
  if (!adminUsername || !targetUserId)
    return res.status(400).json({ success: false, message: "Missing adminUsername or targetUserId" });
  try {
    const a = await pool.query("SELECT id FROM master_data.users WHERE username=$1 AND role='client_admin'", [adminUsername]);
    if (!a.rows.length) return res.status(404).json({ success: false, message: "Invalid client_admin" });
    const u = await pool.query("SELECT created_by FROM master_data.users WHERE id=$1 AND role='user'", [targetUserId]);
    if (!u.rows.length || u.rows[0].created_by !== a.rows[0].id)
      return res.status(403).json({ success: false, message: "Not authorized for this user" });
    const uw = await pool.query("SELECT workspace_id FROM master_data.user_workspaces WHERE user_id=$1", [targetUserId]);
    const ur = await pool.query("SELECT report_id FROM master_data.user_reports WHERE user_id=$1", [targetUserId]);
    res.json({ success: true, workspaceIds: uw.rows.map((r) => r.workspace_id), reportIds: ur.rows.map((r) => r.report_id) });
  } catch (err) {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

const createClientAdmin = async (req, res) => {
  const { adminUsername, newClientAdminUsername, managementUsername, newClientAdminTempPassword } = req.body;
  if (!adminUsername || !newClientAdminUsername || !managementUsername || !newClientAdminTempPassword)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT id, role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length) return res.status(401).json({ success: false, message: "Invalid admin" });
    if (adminQ.rows[0].role !== "super_admin")
      return res.status(403).json({ success: false, message: "Only super_admin can create client_admin" });
    const hashed = await bcrypt.hash(newClientAdminTempPassword, 10);
    await pool.query(
      `INSERT INTO master_data.users (username,management_username,password,role,created_by,created_date,validity_date)
       VALUES($1,$2,$3,'client_admin',$4,NOW(),NOW()+INTERVAL '1 year')`,
      [newClientAdminUsername, managementUsername, hashed, adminQ.rows[0].id]
    );
    await sendWelcomeEmail(newClientAdminUsername, newClientAdminTempPassword, "client_admin");
    res.json({ success: true, message: "Client admin created. Email sent." });
  } catch (error) {
    console.error("Error creating client admin:", error);
    const msg = error.message?.startsWith("Failed to send") ? "Account created but email failed" : "Internal server error.";
    res.status(500).json({ success: false, message: msg });
  }
};

const createUserAccount = async (req, res) => {
  const { adminUsername, newUserUsername, newUserPassword } = req.body;
  if (!adminUsername || !newUserUsername || !newUserPassword)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT id, role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length) return res.status(401).json({ success: false, message: "Invalid admin" });
    if (adminQ.rows[0].role !== "client_admin")
      return res.status(403).json({ success: false, message: "Only client_admin can create users" });
    const hashed = await bcrypt.hash(newUserPassword, 10);
    await pool.query(
      `INSERT INTO master_data.users (username,password,role,created_by,created_date,validity_date)
       VALUES($1,$2,'user',$3,NOW(),NOW()+INTERVAL '1 year')`,
      [newUserUsername, hashed, adminQ.rows[0].id]
    );
    await sendWelcomeEmail(newUserUsername, newUserPassword, "user");
    res.json({ success: true, message: "User created. Email sent." });
  } catch (error) {
    const msg = error.message?.startsWith("Failed to send") ? "Account created but email failed" : "Internal server error.";
    res.status(500).json({ success: false, message: msg });
  }
};

const assignAccess = async (req, res) => {
  const { adminUsername, targetUserUsername, workspaceIds, reportIds } = req.body;
  if (!adminUsername || !targetUserUsername)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT id, role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length) return res.status(401).json({ success: false, message: "Invalid admin" });
    if (adminQ.rows[0].role !== "client_admin")
      return res.status(403).json({ success: false, message: "Only client_admin can assign access" });
    const userQ = await pool.query("SELECT id FROM master_data.users WHERE username=$1", [targetUserUsername]);
    if (!userQ.rows.length) return res.status(404).json({ success: false, message: "Target user not found" });
    const uid = userQ.rows[0].id;
    for (const ws of (workspaceIds || []))
      await pool.query("INSERT INTO master_data.user_workspaces (user_id,workspace_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [uid, ws]);
    for (const r of (reportIds || []))
      await pool.query("INSERT INTO master_data.user_reports (user_id,report_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [uid, r]);
    res.json({ success: true, message: "Access assigned successfully." });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const revokeAccess = async (req, res) => {
  const { adminUsername, targetUserUsername, workspaceIds, reportIds } = req.body;
  if (!adminUsername || !targetUserUsername)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT id, role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length) return res.status(401).json({ success: false, message: "Invalid admin" });
    if (adminQ.rows[0].role !== "client_admin")
      return res.status(403).json({ success: false, message: "Only client_admin can revoke access" });
    const userQ = await pool.query("SELECT id FROM master_data.users WHERE username=$1", [targetUserUsername]);
    if (!userQ.rows.length) return res.status(404).json({ success: false, message: "Target user not found" });
    const uid = userQ.rows[0].id;
    for (const ws of (workspaceIds || []))
      await pool.query("DELETE FROM master_data.user_workspaces WHERE user_id=$1 AND workspace_id=$2", [uid, ws]);
    for (const r of (reportIds || []))
      await pool.query("DELETE FROM master_data.user_reports WHERE user_id=$1 AND report_id=$2", [uid, r]);
    res.json({ success: true, message: "Access revoked successfully." });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const toggleUserStatus = async (req, res) => {
  const { adminUsername, userId } = req.body;
  if (!adminUsername || userId == null)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length) return res.status(401).json({ success: false, message: "Invalid admin" });
    if (adminQ.rows[0].role !== "super_admin")
      return res.status(403).json({ success: false, message: "Only super_admin can toggle status" });
    const upd = await pool.query(
      "UPDATE master_data.users SET is_active = NOT is_active WHERE id=$1 RETURNING is_active", [userId]
    );
    if (!upd.rows.length) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, message: "User status updated.", newStatus: upd.rows[0].is_active });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error." });
  }
};

const addWorkspace = async (req, res) => {
  const { adminUsername, workspaceId, workspaceName } = req.body;
  if (!adminUsername || !workspaceId || !workspaceName)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length || adminQ.rows[0].role !== "client_admin")
      return res.status(403).json({ success: false, message: "Only client_admin can add workspaces" });
    const token = await getAccessTokenForAdmin(adminUsername);
    try {
      await axios.get(`https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}`, { headers: { Authorization: `Bearer ${token}` } });
    } catch { return res.status(400).json({ success: false, message: "Workspace ID not found in Power BI service" }); }
    await pool.query("INSERT INTO master_data.workspaces (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING", [workspaceId, workspaceName]);
    res.json({ success: true, message: "Workspace created." });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const addReport = async (req, res) => {
  const { adminUsername, reportId, workspaceId } = req.body;
  let reportName = req.body.reportName;
  if (!adminUsername || !reportId || !reportName || !workspaceId)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length || adminQ.rows[0].role !== "client_admin")
      return res.status(403).json({ success: false, message: "Only client_admin can add reports" });
    const token = await getAccessTokenForAdmin(adminUsername);
    try {
      await axios.get(`https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}`, { headers: { Authorization: `Bearer ${token}` } });
    } catch { return res.status(400).json({ success: false, message: "Workspace ID not found in Power BI service" }); }
    try {
      const reportRes = await axios.get(`https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}/reports/${reportId}`, { headers: { Authorization: `Bearer ${token}` } });
      if (reportRes.data.name) reportName = reportRes.data.name;
    } catch { return res.status(400).json({ success: false, message: "Report ID not found in that workspace" }); }
    await pool.query(
      `INSERT INTO master_data.reports (id, name, workspace_id) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET name=$2, workspace_id=$3`,
      [reportId, reportName, workspaceId]
    );
    res.json({ success: true, message: "Report added successfully." });
  } catch (error) {
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const deleteWorkspace = async (req, res) => {
  const { adminUsername, workspaceId } = req.body;
  if (!adminUsername || !workspaceId)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length || adminQ.rows[0].role !== "client_admin")
      return res.status(403).json({ success: false, message: "Only client_admin can delete workspaces" });
    await pool.query("DELETE FROM master_data.reports WHERE workspace_id=$1", [workspaceId]);
    await pool.query("DELETE FROM master_data.workspaces WHERE id=$1", [workspaceId]);
    res.json({ success: true, message: "Workspace deleted." });
  } catch (err) {
    res.status(500).json({ success: false, message: "Internal server error." });
  }
};

const deleteReport = async (req, res) => {
  const { adminUsername, reportId } = req.body;
  if (!adminUsername || !reportId)
    return res.status(400).json({ success: false, message: "Missing fields" });
  try {
    const adminQ = await pool.query("SELECT role FROM master_data.users WHERE username=$1", [adminUsername]);
    if (!adminQ.rows.length || adminQ.rows[0].role !== "client_admin")
      return res.status(403).json({ success: false, message: "Only client_admin can delete reports" });
    await pool.query("DELETE FROM master_data.user_reports WHERE report_id=$1", [reportId]);
    await pool.query("DELETE FROM master_data.reports WHERE id=$1", [reportId]);
    res.json({ success: true, message: "Report deleted." });
  } catch (err) {
    res.status(500).json({ success: false, message: "Internal server error." });
  }
};

module.exports = {
  validateAndStoreCredentials, getCredentials, getWorkspaces, getClientAdmins,
  getClientUsers, getUserAccess, createClientAdmin, createUserAccount,
  assignAccess, revokeAccess, toggleUserStatus, addWorkspace, addReport,
  deleteWorkspace, deleteReport,
};
