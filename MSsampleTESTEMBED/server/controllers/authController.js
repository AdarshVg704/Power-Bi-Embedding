// server/controllers/authController.js
const bcrypt = require("bcrypt");
const pool = require("../config/db");
const {
  getAccessTokenFromEnv,
  getAccessTokenForAdmin,
  fetchAllWorkspacesAndReports,
  fetchUserWorkspacesAndReports,
  getEmbedToken,
} = require("../services/powerbiService");

const login = async (req, res) => {
  let { username, password } = req.body;
  username = username.toLowerCase();
  try {
    const userQ = await pool.query(
      "SELECT id, password, role, is_active, validity_date FROM master_data.users WHERE lower(username)=$1",
      [username]
    );
    if (!userQ.rows.length)
      return res.status(401).json({ success: false, message: "Invalid credentials" });

    const { id: userId, password: storedPassword, role, is_active, validity_date } = userQ.rows[0];
    if (!is_active)
      return res.status(403).json({ success: false, message: "Account inactive. Contact admin." });
    if (new Date() > new Date(validity_date))
      return res.status(403).json({ success: false, message: "Account expired. Contact admin." });

    const match = await bcrypt.compare(password, storedPassword);
    if (!match)
      return res.status(401).json({ success: false, message: "Invalid credentials" });

    let workspaces = [];
    let spCredsValid = true;
    if (role === "client_admin") {
      try {
        const token = await getAccessTokenForAdmin(username);
        workspaces = await fetchAllWorkspacesAndReports(token);
      } catch { spCredsValid = false; }
    } else {
      try {
        const token = await getAccessTokenFromEnv();
        workspaces = await fetchUserWorkspacesAndReports(userId, token);
      } catch { workspaces = []; }
    }

    return res.json({ success: true, user: { id: userId, username, role, workspaces }, spCredsValid });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ success: false, message: "Server error during login" });
  }
};

const resetPassword = async (req, res) => {
  const { username, currentPassword, newPassword } = req.body;
  if (!username || !currentPassword || !newPassword)
    return res.status(400).json({ success: false, message: "Missing fields." });
  try {
    const userQuery = await pool.query(
      "SELECT password FROM master_data.users WHERE username=$1", [username]
    );
    if (!userQuery.rows.length)
      return res.status(404).json({ success: false, message: "User not found." });
    const isMatch = await bcrypt.compare(currentPassword, userQuery.rows[0].password);
    if (!isMatch)
      return res.status(401).json({ success: false, message: "Incorrect current password." });
    const hashed = await bcrypt.hash(newPassword, 10);
    await pool.query("UPDATE master_data.users SET password=$1 WHERE username=$2", [hashed, username]);
    res.json({ success: true, message: "Password updated successfully." });
  } catch (error) {
    console.error("Error updating password:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const getEmbedTokenRoute = async (req, res) => {
  try {
    const { workspaceId, reportId } = req.params;
    const accessToken = await getAccessTokenFromEnv();
    const embedToken = await getEmbedToken(reportId, workspaceId, accessToken);
    res.json({ success: true, embedToken });
  } catch (error) {
    console.error("Error getting embed token:", error);
    res.status(500).json({ success: false, message: "Failed to get embed token" });
  }
};

const getUserFilters = async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await pool.query(
      `SELECT report_id, table_name, column_name, filter_type, filter_values
       FROM master_data.report_filters WHERE user_id=$1`,
      [userId]
    );
    res.json({ success: true, filters: result.rows || [] });
  } catch (error) {
    console.error("Error fetching user filters:", error);
    res.status(500).json({ success: false, message: "Failed to fetch filters" });
  }
};

module.exports = { login, resetPassword, getEmbedTokenRoute, getUserFilters };
