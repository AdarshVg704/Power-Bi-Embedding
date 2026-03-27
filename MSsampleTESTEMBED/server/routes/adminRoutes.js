// server/routes/adminRoutes.js
const express = require("express");
const router = express.Router();
const {
  validateAndStoreCredentials, getCredentials, getWorkspaces, getClientAdmins,
  getClientUsers, getUserAccess, createClientAdmin, createUserAccount,
  assignAccess, revokeAccess, toggleUserStatus, addWorkspace, addReport,
  deleteWorkspace, deleteReport,
} = require("../controllers/adminController");

router.post("/admin/validateAndStoreCredentials", validateAndStoreCredentials);
router.get("/admin/getCredentials",  getCredentials);
router.get("/admin/getWorkspaces",   getWorkspaces);
router.get("/admin/getClientAdmins", getClientAdmins);
router.get("/admin/getClientUsers",  getClientUsers);
router.get("/admin/getUserAccess",   getUserAccess);
router.post("/admin/createClientAdmin",  createClientAdmin);
router.post("/admin/createUserAccount",  createUserAccount);
router.post("/admin/assignAccess",       assignAccess);
router.post("/admin/revokeAccess",       revokeAccess);
router.post("/admin/toggleUserStatus",   toggleUserStatus);
router.post("/admin/addWorkspace",       addWorkspace);
router.post("/admin/addReport",          addReport);
router.post("/admin/deleteWorkspace",    deleteWorkspace);
router.post("/admin/deleteReport",       deleteReport);

module.exports = router;
