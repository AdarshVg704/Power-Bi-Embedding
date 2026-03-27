// server/services/powerbiService.js
const axios = require("axios");
const querystring = require("querystring");
const pool = require("../config/db");
require("dotenv").config();

async function getAccessTokenFromEnv() {
  const { CLIENT_ID, CLIENT_SECRET, TENANT_ID } = process.env;
  const tokenResponse = await axios.post(
    `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/token`,
    querystring.stringify({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      scope: "https://analysis.windows.net/powerbi/api/.default",
      grant_type: "client_credentials",
    }),
    { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
  );
  return tokenResponse.data.access_token;
}

async function getAccessTokenForAdmin(adminUsername) {
  const credRes = await pool.query(
    `SELECT tenant_id, client_id, client_secret
     FROM master_data.client_credentials WHERE admin_username = $1`,
    [adminUsername]
  );
  if (credRes.rows.length === 0) throw new Error("No credentials found for admin");
  const { tenant_id, client_id, client_secret } = credRes.rows[0];
  const tokenResponse = await axios.post(
    `https://login.microsoftonline.com/${tenant_id}/oauth2/v2.0/token`,
    querystring.stringify({
      client_id, client_secret,
      scope: "https://analysis.windows.net/powerbi/api/.default",
      grant_type: "client_credentials",
    }),
    { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
  );
  return tokenResponse.data.access_token;
}

async function getEmbedToken(reportId, workspaceId, accessToken) {
  const response = await axios.post(
    `https://api.powerbi.com/v1.0/myorg/groups/${workspaceId}/reports/${reportId}/GenerateToken`,
    { datasets: [], accessLevel: "View" },
    { headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" } }
  );
  return response.data.token;
}

async function fetchWorkspaceAndReportDetails(workspaces, accessToken) {
  return Promise.all(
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
      return { id: workspace.id, name: wsRes.data.name, reports: enrichedReports };
    })
  );
}

async function fetchAllWorkspacesAndReports(accessToken) {
  const wsResult = await pool.query("SELECT id, name FROM master_data.workspaces");
  const workspaces = wsResult.rows.map((row) => ({ id: row.id, name: row.name, reports: [] }));
  for (const ws of workspaces) {
    const repResult = await pool.query(
      "SELECT id, name FROM master_data.reports WHERE workspace_id = $1", [ws.id]
    );
    ws.reports = repResult.rows;
  }
  return fetchWorkspaceAndReportDetails(workspaces, accessToken);
}

async function fetchUserWorkspacesAndReports(userId, accessToken) {
  const wsRes = await pool.query(
    `SELECT w.id, w.name FROM master_data.workspaces w
     JOIN master_data.user_workspaces uw ON w.id = uw.workspace_id WHERE uw.user_id = $1`,
    [userId]
  );
  const reportRes = await pool.query(
    `SELECT r.id, r.workspace_id, r.name FROM master_data.reports r
     JOIN master_data.user_reports ur ON r.id = ur.report_id WHERE ur.user_id = $1`,
    [userId]
  );
  const workspaces = wsRes.rows.map((ws) => ({
    id: ws.id, name: ws.name,
    reports: reportRes.rows.filter((r) => r.workspace_id === ws.id),
  }));
  return fetchWorkspaceAndReportDetails(workspaces, accessToken);
}

module.exports = {
  getAccessTokenFromEnv,
  getAccessTokenForAdmin,
  getEmbedToken,
  fetchAllWorkspacesAndReports,
  fetchUserWorkspacesAndReports,
};
