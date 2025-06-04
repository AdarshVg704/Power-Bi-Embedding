// ser.js
const express = require("express");
const axios = require("axios");
const querystring = require("querystring");
const cors = require("cors");
const { Pool } = require("pg");
const bcrypt = require("bcrypt");
const nodemailer = require("nodemailer");
const path = require("path");
const app = express();
app.use(cors());
app.use(express.json());
require("dotenv").config();

// -----------------------------------------------------------------------
// ENV CREDENTIALS (for super_admin fallback)
const ENV_CLIENT_ID = process.env.CLIENT_ID;
const ENV_CLIENT_SECRET = process.env.CLIENT_SECRET;
const ENV_TENANT_ID = process.env.TENANT_ID;

// -----------------------------------------------------------------------
// PostgreSQL Connection Configuration
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

// -----------------------------------------------------------------------
// Email Configuration
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// -----------------------------------------------------------------------
// Helper: Send Welcome Email
const sendWelcomeEmail = async (email, tempPassword, role) => {
  const resetLink = `${process.env.FRONTEND_URL}/reset-password?email=${encodeURIComponent(
    email
  )}&tempPassword=${encodeURIComponent(tempPassword)}`;
  const subject = `Your ${
    role === "client_admin" ? "Client Admin" : "User"
  } Account Created`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2c3e50;">Welcome to BI Analytics Portal!</h2>
      <p>Your ${role} account has been successfully created. Here are your credentials:</p>
      <div style="background: #f8f9fa; padding: 15px; border-radius: 5px;">
        <p><strong>Username:</strong> ${email}</p>
        <p><strong>Temporary Password:</strong> ${tempPassword}</p>
      </div>
      <p style="margin-top: 20px;">Please reset your password immediately:</p>
      <a href="${resetLink}" style="display: inline-block; background: #3498db; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Reset Password</a>
      <p style="margin-top: 30px; color: #7f8c8d;">If you didn't request this account, please contact support immediately.</p>
    </div>
  `;
  try {
    await transporter.sendMail({
      from: `"BI Analytics Portal" <${process.env.EMAIL_USER}>`,
      to: email,
      subject,
      html,
    });
    console.log(`Welcome email sent to ${email}`);
  } catch (error) {
    console.error(`Error sending email to ${email}:`, error);
    throw new Error("Failed to send welcome email");
  }
};

// -----------------------------------------------------------------------
// Token Retrieval Functions
async function getAccessTokenFromEnv() {
  try {
    const tokenResponse = await axios.post(
      `https://login.microsoftonline.com/${ENV_TENANT_ID}/oauth2/v2.0/token`,
      querystring.stringify({
        client_id: ENV_CLIENT_ID,
        client_secret: ENV_CLIENT_SECRET,
        scope: "https://analysis.windows.net/powerbi/api/.default",
        grant_type: "client_credentials",
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );
    return tokenResponse.data.access_token;
  } catch (error) {
    console.error("Error fetching access token from env:", error);
    throw new Error("Failed to fetch access token");
  }
}

async function getAccessTokenForAdmin(adminUsername) {
  try {
    const credRes = await pool.query(
      `
        SELECT tenant_id, client_id, client_secret
        FROM master_data.client_credentials
        WHERE admin_username = $1
      `,
      [adminUsername]
    );
    if (credRes.rows.length === 0) {
      throw new Error("No credentials found for admin");
    }
    const { tenant_id, client_id, client_secret } = credRes.rows[0];
    const tokenResponse = await axios.post(
      `https://login.microsoftonline.com/${tenant_id}/oauth2/v2.0/token`,
      querystring.stringify({
        client_id,
        client_secret,
        scope: "https://analysis.windows.net/powerbi/api/.default",
        grant_type: "client_credentials",
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );
    return tokenResponse.data.access_token;
  } catch (error) {
    console.error(
      "Error fetching access token for admin:",
      error.response ? error.response.data : error
    );
    throw new Error("Failed to fetch access token for admin");
  }
}

// -----------------------------------------------------------------------
// Power BI Embed Token Generation
async function getEmbedToken(reportId, workspaceId, accessToken) {
  try {
    const response = await axios.post(
      `https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}/reports/${reportId}/GenerateToken`,
      { datasets: [], accessLevel: "View" },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );
    return response.data.token;
  } catch (error) {
    console.error("Error generating embed token:", error);
    throw new Error("Failed to generate embed token");
  }
}

// -----------------------------------------------------------------------
// Helper: Fetch Workspace & Report Details
async function fetchWorkspaceAndReportDetails(workspaces, accessToken) {
  try {
    return await Promise.all(
      workspaces.map(async (workspace) => {
        const wsRes = await axios.get(
          `https://api.powerbi.com/v1.0/myorg/groups/${workspace.id}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        const enrichedReports = await Promise.all(
          workspace.reports.map(async (report) => {
            const rRes = await axios.get(
              `https://api.powerbi.com/v1.0/myorg/groups/${workspace.id}/reports/${report.id}`,
              { headers: { Authorization: `Bearer ${accessToken}` } }
            );
            return { ...report, name: rRes.data.name };
          })
        );
        return {
          id: workspace.id,
          name: wsRes.data.name,
          reports: enrichedReports,
        };
      })
    );
  } catch (error) {
    console.error("Error fetching workspace/report details:", error);
    throw new Error("Failed to fetch workspace/report details");
  }
}

async function fetchAllWorkspacesAndReports(accessToken) {
  try {
    const wsResult = await pool.query(
      "SELECT id, name FROM master_data.workspaces"
    );
    const workspaces = wsResult.rows.map((row) => ({
      id: row.id,
      name: row.name,
      reports: [],
    }));
    for (const ws of workspaces) {
      const repResult = await pool.query(
        "SELECT id, name FROM master_data.reports WHERE workspace_id = $1",
        [ws.id]
      );
      ws.reports = repResult.rows;
    }
    return await fetchWorkspaceAndReportDetails(workspaces, accessToken);
  } catch (error) {
    console.error("Error fetching all WS/reports:", error);
    throw new Error("Failed to fetch all WS/reports");
  }
}

async function fetchUserWorkspacesAndReports(userId, accessToken) {
  try {
    const wsRes = await pool.query(
      `SELECT w.id, w.name
         FROM master_data.workspaces w
         JOIN master_data.user_workspaces uw ON w.id = uw.workspace_id
         WHERE uw.user_id = $1`,
      [userId]
    );
    const reportRes = await pool.query(
      `SELECT r.id, r.workspace_id, r.name
         FROM master_data.reports r
         JOIN master_data.user_reports ur ON r.id = ur.report_id
         WHERE ur.user_id = $1`,
      [userId]
    );
    const workspaces = wsRes.rows.map((ws) => ({
      id: ws.id,
      name: ws.name,
      reports: reportRes.rows.filter((r) => r.workspace_id === ws.id),
    }));
    return await fetchWorkspaceAndReportDetails(workspaces, accessToken);
  } catch (error) {
    console.error("Error fetching user WS/reports:", error);
    throw new Error("Failed to fetch user WS/reports");
  }
}

// -----------------------------------------------------------------------
// Validate & Store SP Credentials
app.post("/admin/validateAndStoreCredentials", async (req, res) => {
  const { adminUsername, tenant_id, client_id, client_secret } = req.body;
  if (!adminUsername || !tenant_id || !client_id || !client_secret) {
    return res
      .status(400)
      .json({ success: false, message: "Missing required fields" });
  }
  try {
    const tokenResponse = await axios.post(
      `https://login.microsoftonline.com/${tenant_id}/oauth2/v2.0/token`,
      querystring.stringify({
        client_id,
        client_secret,
        scope: "https://analysis.windows.net/powerbi/api/.default",
        grant_type: "client_credentials",
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );
    const accessToken = tokenResponse.data.access_token;
    if (!accessToken) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid credentials." });
    }
    await pool.query(
      `INSERT INTO master_data.client_credentials
         (admin_username, tenant_id, client_id, client_secret, created_at, updated_at)
       VALUES ($1,$2,$3,$4,NOW(),NOW())
       ON CONFLICT (admin_username) DO UPDATE
         SET tenant_id=$2, client_id=$3, client_secret=$4, updated_at=NOW()`,
      [adminUsername, tenant_id, client_id, client_secret]
    );
    res.json({ success: true, message: "Credentials stored." });
  } catch (error) {
    console.error("Error validating credentials:", error);
    res.status(400).json({
      success: false,
      message: "Invalid credentials. Could not validate.",
    });
  }
});

// ─── Return stored SP credentials ─────────────────────────────────────────
app.get("/admin/getCredentials", async (req, res) => {
  const { adminUsername } = req.query;
  if (!adminUsername) {
    return res
      .status(400)
      .json({ success: false, message: "Missing adminUsername" });
  }
  try {
    const result = await pool.query(
      `SELECT tenant_id, client_id, client_secret
         FROM master_data.client_credentials
         WHERE admin_username = $1`,
      [adminUsername]
    );
    if (result.rows.length === 0) {
      return res.json({ success: false, message: "No credentials found" });
    }
    res.json({ success: true, credentials: result.rows[0] });
  } catch (err) {
    console.error("Error fetching credentials:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ─── Return workspaces & reports using stored SP creds ────────────────────
app.get("/admin/getWorkspaces", async (req, res) => {
  const { adminUsername } = req.query;
  if (!adminUsername) {
    return res
      .status(400)
      .json({ success: false, message: "Missing adminUsername" });
  }
  try {
    const token = await getAccessTokenForAdmin(adminUsername);
    const workspaces = await fetchAllWorkspacesAndReports(token);
    res.json({ success: true, workspaces });
  } catch (err) {
    console.error("Error fetching workspaces:", err);
    res
      .status(500)
      .json({ success: false, message: "Failed to fetch workspaces" });
  }
});

// ─── NEW: GET all active “user” accounts for this client_admin ─────────────
app.get("/admin/getClientUsers", async (req, res) => {
  const { adminUsername } = req.query;
  if (!adminUsername) {
    return res
      .status(400)
      .json({ success: false, message: "Missing adminUsername" });
  }
  try {
    const a = await pool.query(
      "SELECT id FROM master_data.users WHERE username=$1 AND role='client_admin'",
      [adminUsername]
    );
    if (a.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Invalid client_admin" });
    }
    const adminId = a.rows[0].id;
    const u = await pool.query(
      `SELECT id, username
         FROM master_data.users
         WHERE created_by=$1 AND role='user' AND is_active = true`,
      [adminId]
    );
    res.json({ success: true, users: u.rows });
  } catch (err) {
    console.error("Error fetching client users:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ─── NEW: GET current workspace+report access for a given user ────────────
app.get("/admin/getUserAccess", async (req, res) => {
  const { adminUsername, targetUserId } = req.query;
  if (!adminUsername || !targetUserId) {
    return res
      .status(400)
      .json({ success: false, message: "Missing adminUsername or targetUserId" });
  }
  try {
    // verify client_admin
    const a = await pool.query(
      "SELECT id FROM master_data.users WHERE username=$1 AND role='client_admin'",
      [adminUsername]
    );
    if (!a.rows.length) {
      return res
        .status(404)
        .json({ success: false, message: "Invalid client_admin" });
    }
    const adminId = a.rows[0].id;
    // verify user belongs to them
    const u = await pool.query(
      "SELECT created_by FROM master_data.users WHERE id=$1 AND role='user'",
      [targetUserId]
    );
    if (!u.rows.length || u.rows[0].created_by !== adminId) {
      return res
        .status(403)
        .json({ success: false, message: "Not authorized for this user" });
    }
    // fetch assignments
    const uw = await pool.query(
      "SELECT workspace_id FROM master_data.user_workspaces WHERE user_id=$1",
      [targetUserId]
    );
    const ur = await pool.query(
      "SELECT report_id FROM master_data.user_reports WHERE user_id=$1",
      [targetUserId]
    );
    res.json({
      success: true,
      workspaceIds: uw.rows.map((r) => r.workspace_id),
      reportIds: ur.rows.map((r) => r.report_id),
    });
  } catch (err) {
    console.error("Error fetching user access:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// -----------------------------------------------------------------------
// Login
app.post("/login", async (req, res) => {
  let { username, password } = req.body;
  username = username.toLowerCase();

  try {
    // 1) verify user exists & password
    const userQ = await pool.query(
      "SELECT id,password,role,is_active,validity_date FROM master_data.users WHERE lower(username)=$1",
      [username]
    );
    if (userQ.rows.length === 0) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }
    const {
      id: userId,
      password: storedPassword,
      role,
      is_active,
      validity_date,
    } = userQ.rows[0];

    if (!is_active) {
      return res
        .status(403)
        .json({ success: false, message: "Account inactive. Contact admin." });
    }
    if (new Date() > new Date(validity_date)) {
      return res
        .status(403)
        .json({ success: false, message: "Account expired. Contact admin." });
    }
    const match = await bcrypt.compare(password, storedPassword);
    if (!match) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    // 2) Attempt to fetch SP-based workspaces ONLY if client_admin
    let workspaces = [];
    let spCredsValid = true;

    if (role === "client_admin") {
      try {
        const token = await getAccessTokenForAdmin(username);
        workspaces = await fetchAllWorkspacesAndReports(token);
      } catch (err) {
        // instead of failing login, mark creds invalid & leave workspaces empty
        console.error("SP creds invalid at login:", err);
        spCredsValid = false;
        workspaces = [];
      }
    } else {
      // regular user: use ENV SP fallback
      const token = await getAccessTokenFromEnv();
      try {
        workspaces = await fetchUserWorkspacesAndReports(userId, token);
      } catch {
        workspaces = [];
      }
    }

    // 3) Return success + spCredsValid flag
    return res.json({
      success: true,
      user: {
        id: userId,
        username,
        role,
        workspaces,
      },
      spCredsValid,
    });
 } catch (err) {
    console.error("Login error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Server error during login" });
  }
});

// -----------------------------------------------------------------------
// Reset Password
// -----------------------------------------------------------------------
app.post("/api/resetPassword", async (req, res) => {
  const { username, currentPassword, newPassword } = req.body;
  if (!username || !currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: "Missing fields." });
  }
  try {
    const userQuery = await pool.query(
      "SELECT password FROM master_data.users WHERE username=$1",
      [username]
    );
    if (userQuery.rows.length === 0) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    const storedPassword = userQuery.rows[0].password;
    const isMatch = await bcrypt.compare(currentPassword, storedPassword);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Incorrect current password." });
    }
    const hashed = await bcrypt.hash(newPassword, 10);
    await pool.query(
      "UPDATE master_data.users SET password=$1 WHERE username=$2",
      [hashed, username]
    );
    res.json({ success: true, message: "Password updated successfully." });
  } catch (error) {
    console.error("Error updating password:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

// -----------------------------------------------------------------------
// GET Client Admins
// -----------------------------------------------------------------------
app.get("/admin/getClientAdmins", async (req, res) => {
  try {
    const clientAdminsRes = await pool.query(`
      SELECT u.id,u.username,u.management_username,u.is_active,u.created_date,u.validity_date,
        json_agg(json_build_object(
          'id',subu.id,
          'username',subu.username,
          'is_active',subu.is_active,
          'created_date',subu.created_date,
          'validity_date',subu.validity_date
        )) FILTER (WHERE subu.id IS NOT NULL) AS users
      FROM master_data.users u
      LEFT JOIN master_data.users subu ON subu.created_by=u.id
      WHERE u.role='client_admin'
      GROUP BY u.id
    `);
    res.json({
      success: true,
      clientAdmins: clientAdminsRes.rows.map((row) => ({
        ...row,
        users: row.users || [],
      })),
    });
  } catch (error) {
    console.error("Error fetching client admins:", error);
    res.status(500).json({ success: false, message: "Failed to fetch client admins" });
  }
});

// -----------------------------------------------------------------------
// Create Client Admin
// -----------------------------------------------------------------------
app.post("/admin/createClientAdmin", async (req, res) => {
  const {
    adminUsername,
    newClientAdminUsername,
    managementUsername,
    newClientAdminTempPassword,
  } = req.body;
  if (
    !adminUsername ||
    !newClientAdminUsername ||
    !managementUsername ||
    !newClientAdminTempPassword
  ) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }
  try {
    const adminQ = await pool.query(
      "SELECT id,role FROM master_data.users WHERE username=$1",
      [adminUsername]
    );
    if (adminQ.rows.length === 0) {
      return res.status(401).json({ success: false, message: "Invalid admin" });
    }
    const { id: aid, role } = adminQ.rows[0];
    if (role !== "super_admin") {
      return res
        .status(403)
        .json({ success: false, message: "Only super_admin can create client_admin" });
    }
    const hashed = await bcrypt.hash(newClientAdminTempPassword, 10);
    await pool.query(
      `INSERT INTO master_data.users
         (username,management_username,password,role,created_by,created_date,validity_date)
       VALUES($1,$2,$3,'client_admin',$4,NOW(),NOW()+INTERVAL '1 year')`,
      [newClientAdminUsername, managementUsername, hashed, aid]
    );
    await sendWelcomeEmail(newClientAdminUsername, newClientAdminTempPassword, "client_admin");
    res.json({ success: true, message: "Client admin created. Email sent." });
  } catch (error) {
    console.error("Error creating client admin:", error);
    const msg = error.message.startsWith("Failed to send")
      ? "Account created but email failed"
      : "Internal server error.";
    res.status(500).json({ success: false, message: msg });
  }
});

// -----------------------------------------------------------------------
// Create User Account
// -----------------------------------------------------------------------
app.post("/admin/createUserAccount", async (req, res) => {
  const { adminUsername, newUserUsername, newUserPassword } = req.body;
  if (!adminUsername || !newUserUsername || !newUserPassword) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }
  try {
    const adminQ = await pool.query(
      "SELECT id,role FROM master_data.users WHERE username=$1",
      [adminUsername]
    );
    if (adminQ.rows.length === 0) {
      return res.status(401).json({ success: false, message: "Invalid admin" });
    }
    const { id: aid, role } = adminQ.rows[0];
    if (role !== "client_admin") {
      return res
        .status(403)
        .json({ success: false, message: "Only client_admin can create users" });
    }
    const hashed = await bcrypt.hash(newUserPassword, 10);
    await pool.query(
      `INSERT INTO master_data.users
         (username,password,role,created_by,created_date,validity_date)
       VALUES($1,$2,'user',$3,NOW(),NOW()+INTERVAL '1 year')`,
      [newUserUsername, hashed, aid]
    );
    await sendWelcomeEmail(newUserUsername, newUserPassword, "user");
    res.json({ success: true, message: "User created. Email sent." });
  } catch (error) {
    console.error("Error creating user account:", error);
    const msg = error.message.startsWith("Failed to send")
      ? "Account created but email failed"
      : "Internal server error.";
    res.status(500).json({ success: false, message: msg });
  }
});

// -----------------------------------------------------------------------
// Assign Access
// -----------------------------------------------------------------------
app.post("/admin/assignAccess", async (req, res) => {
  const { adminUsername, targetUserUsername, workspaceIds, reportIds } = req.body;
  if (!adminUsername || !targetUserUsername) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }
  try {
    const adminQ = await pool.query(
      "SELECT id,role FROM master_data.users WHERE username=$1",
      [adminUsername]
    );
    if (adminQ.rows.length === 0) {
      return res.status(401).json({ success: false, message: "Invalid admin" });
    }
    const { id: aid, role } = adminQ.rows[0];
    if (role !== "client_admin") {
      return res
        .status(403)
        .json({ success: false, message: "Only client_admin can assign access" });
    }
    const userQ = await pool.query(
      "SELECT id FROM master_data.users WHERE username=$1",
      [targetUserUsername]
    );
    if (userQ.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Target user not found" });
    }
    const uid = userQ.rows[0].id;
    if (workspaceIds && Array.isArray(workspaceIds)) {
      for (const ws of workspaceIds) {
        await pool.query(
          `INSERT INTO master_data.user_workspaces (user_id,workspace_id)
             VALUES($1,$2) ON CONFLICT DO NOTHING`,
          [uid, ws]
        );
      }
    }
    if (reportIds && Array.isArray(reportIds)) {
      for (const r of reportIds) {
        await pool.query(
          `INSERT INTO master_data.user_reports (user_id,report_id)
             VALUES($1,$2) ON CONFLICT DO NOTHING`,
          [uid, r]
        );
      }
    }
    res.json({ success: true, message: "Access assigned successfully." });
  } catch (error) {
    console.error("Error assigning access:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

// -----------------------------------------------------------------------
// Revoke Access
// -----------------------------------------------------------------------
app.post("/admin/revokeAccess", async (req, res) => {
  const { adminUsername, targetUserUsername, workspaceIds, reportIds } = req.body;
  if (!adminUsername || !targetUserUsername) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }
  try {
    const adminQ = await pool.query(
      "SELECT id,role FROM master_data.users WHERE username=$1",
      [adminUsername]
    );
    if (adminQ.rows.length === 0) {
      return res.status(401).json({ success: false, message: "Invalid admin" });
    }
    const { id: aid, role } = adminQ.rows[0];
    if (role !== "client_admin") {
      return res
        .status(403)
        .json({ success: false, message: "Only client_admin can revoke access" });
    }
    const userQ = await pool.query(
      "SELECT id FROM master_data.users WHERE username=$1",
      [targetUserUsername]
    );
    if (userQ.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Target user not found" });
    }
    const uid = userQ.rows[0].id;
    if (workspaceIds && Array.isArray(workspaceIds)) {
      for (const ws of workspaceIds) {
        await pool.query(
          `DELETE FROM master_data.user_workspaces
             WHERE user_id=$1 AND workspace_id=$2`,
          [uid, ws]
        );
      }
    }
    if (reportIds && Array.isArray(reportIds)) {
      for (const r of reportIds) {
        await pool.query(
          `DELETE FROM master_data.user_reports
             WHERE user_id=$1 AND report_id=$2`,
          [uid, r]
        );
      }
    }
    res.json({ success: true, message: "Access revoked successfully." });
  } catch (error) {
    console.error("Error revoking access:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

// -----------------------------------------------------------------------
// Toggle User Status (super_admin only)
// -----------------------------------------------------------------------
app.post("/admin/toggleUserStatus", async (req, res) => {
  const { adminUsername, userId } = req.body;
  if (!adminUsername || userId == null) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }
  try {
    const adminQ = await pool.query(
      "SELECT role FROM master_data.users WHERE username=$1",
      [adminUsername]
    );
    if (adminQ.rows.length === 0) {
      return res.status(401).json({ success: false, message: "Invalid admin" });
    }
    const { role } = adminQ.rows[0];
    if (role !== "super_admin") {
      return res
        .status(403)
        .json({ success: false, message: "Only super_admin can toggle status" });
    }
    const upd = await pool.query(
      "UPDATE master_data.users SET is_active = NOT is_active WHERE id=$1 RETURNING is_active",
      [userId]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    res.json({ success: true, message: "User status updated.", newStatus: upd.rows[0].is_active });
  } catch (error) {
    console.error("Error toggling status:", error);
    res.status(500).json({ success: false, message: "Internal server error." });
  }
});

// -----------------------------------------------------------------------
// GET User Filters
// -----------------------------------------------------------------------
app.get("/api/getUserFilters/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await pool.query(
      `SELECT report_id, table_name, column_name, filter_type, filter_values
         FROM master_data.report_filters
         WHERE user_id=$1`,
      [userId]
    );
    res.json({ success: true, filters: result.rows || [] });
  } catch (error) {
    console.error("Error fetching user filters:", error);
    res.status(500).json({ success: false, message: "Failed to fetch filters" });
  }
});

// -----------------------------------------------------------------------
// GET Embed Token
// -----------------------------------------------------------------------
app.get("/api/getEmbedToken/:workspaceId/:reportId", async (req, res) => {
  try {
    const { workspaceId, reportId } = req.params;
    const accessToken = await getAccessTokenFromEnv();
    const embedToken = await getEmbedToken(reportId, workspaceId, accessToken);
    res.json({ success: true, embedToken });
  } catch (error) {
    console.error("Error getting embed token:", error);
    res.status(500).json({ success: false, message: "Failed to get embed token" });
  }
});
// -----------------------------------------------------------------------
// Add Workspace (with Power BI validation)
app.post("/admin/addWorkspace", async (req, res) => {
  const { adminUsername, workspaceId, workspaceName } = req.body;
  if (!adminUsername || !workspaceId || !workspaceName) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }
  try {
    const adminQ = await pool.query(
      "SELECT role FROM master_data.users WHERE username=$1",
      [adminUsername]
    );
    if (adminQ.rows.length === 0 || adminQ.rows[0].role !== "client_admin") {
      return res
        .status(403)
        .json({ success: false, message: "Only client_admin can add workspaces" });
    }

    const token = await getAccessTokenForAdmin(adminUsername);
    try {
      await axios.get(
        `https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (err) {
      return res
        .status(400)
        .json({ success: false, message: "Workspace ID not found in Power BI service" });
    }

    await pool.query(
      `INSERT INTO master_data.workspaces (id, name)
         VALUES ($1, $2)
         ON CONFLICT (id) DO NOTHING`,
      [workspaceId, workspaceName]
    );
    res.json({ success: true, message: "Workspace created." });
  } catch (error) {
    console.error("Error adding workspace:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

// -----------------------------------------------------------------------
// Add Report (with enhanced validation + upsert)
app.post("/admin/addReport", async (req, res) => {
  const { adminUsername, reportId, workspaceId } = req.body;
  let reportName = req.body.reportName;

  if (!adminUsername || !reportId || !reportName || !workspaceId) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }

  try {
    // 1) Verify client_admin role
    const adminQ = await pool.query(
      "SELECT role FROM master_data.users WHERE username=$1",
      [adminUsername]
    );
    if (adminQ.rows.length === 0 || adminQ.rows[0].role !== "client_admin") {
      return res
        .status(403)
        .json({ success: false, message: "Only client_admin can add reports" });
    }

    // 2) Fetch SP token
    const token = await getAccessTokenForAdmin(adminUsername);

    // 3) Validate workspace exists in Power BI
    try {
      await axios.get(
        `https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (err) {
      console.error("Workspace validation error:", err.response?.data || err.message);
      return res
        .status(400)
        .json({ success: false, message: "Workspace ID not found in Power BI service" });
    }

    // 4) Validate report in that workspace
    try {
      const reportRes = await axios.get(
        `https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}/reports/${reportId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      // Overwrite reportName with actual name from Power BI if available
      if (reportRes.data.name) {
        reportName = reportRes.data.name;
      }
    } catch (err) {
      console.error("Report validation error:", err.response?.data || err.message);
      return res
        .status(400)
        .json({ success: false, message: "Report ID not found in that workspace" });
    }

    // 5) Upsert into DB
    await pool.query(
      `INSERT INTO master_data.reports (id, name, workspace_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE
           SET name = $2, workspace_id = $3`,
      [reportId, reportName, workspaceId]
    );

    res.json({ success: true, message: "Report added successfully." });
  } catch (error) {
    console.error("Error adding report:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

//----------------------------------------------------------------------

/**
 * Delete a workspace (client_admin only).
 */
app.post("/admin/deleteWorkspace", async (req, res) => {
  const { adminUsername, workspaceId } = req.body;
  if (!adminUsername || !workspaceId) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }

  try {
    // 1) Verify client_admin role
    const adminQ = await pool.query(
      "SELECT role FROM master_data.users WHERE username = $1",
      [adminUsername]
    );
    if (adminQ.rows.length === 0 || adminQ.rows[0].role !== "client_admin") {
      return res
        .status(403)
        .json({ success: false, message: "Only client_admin can delete workspaces" });
    }

    // 2) Remove any dependent reports first (if not cascading in DB)
    await pool.query(
      "DELETE FROM master_data.reports WHERE workspace_id = $1",
      [workspaceId]
    );

    // 3) Delete the workspace
    await pool.query(
      "DELETE FROM master_data.workspaces WHERE id = $1",
      [workspaceId]
    );

    return res.json({ success: true, message: "Workspace deleted." });
  } catch (err) {
    console.error("Error deleting workspace:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error." });
  }
});

/* Delete a report (client_admin only).
*/
app.post("/admin/deleteReport", async (req, res) => {
 const { adminUsername, reportId } = req.body;
 if (!adminUsername || !reportId) {
   return res
     .status(400)
     .json({ success: false, message: "Missing fields" });
 }
 try {
   const adminQ = await pool.query(
     "SELECT role FROM master_data.users WHERE username = $1",
     [adminUsername]
   );
   if (
     adminQ.rows.length === 0 ||
     adminQ.rows[0].role !== "client_admin"
   ) {
     return res
       .status(403)
       .json({ success: false, message: "Only client_admin can delete reports" });
   }
   // remove any user-report links first
   await pool.query(
     "DELETE FROM master_data.user_reports WHERE report_id = $1",
     [reportId]
   );
   // delete the report itself
   await pool.query(
     "DELETE FROM master_data.reports WHERE id = $1",
     [reportId]
   );
   return res.json({ success: true, message: "Report deleted." });
 } catch (err) {
   console.error("Error deleting report:", err);
   return res
     .status(500)
     .json({ success: false, message: "Internal server error." });
 }
});

// -----------------------------------------------------------------------
// Serve React (production) & start server
app.use(express.static(path.join(__dirname, "build")));
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "build", "index.html"));
});
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on ${PORT}`));
