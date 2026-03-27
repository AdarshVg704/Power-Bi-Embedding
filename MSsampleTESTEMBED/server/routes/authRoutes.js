// server/routes/authRoutes.js
const express = require("express");
const router = express.Router();
const { login, resetPassword, getEmbedTokenRoute, getUserFilters } = require("../controllers/authController");

router.post("/login", login);
router.post("/api/resetPassword", resetPassword);
router.get("/api/getEmbedToken/:workspaceId/:reportId", getEmbedTokenRoute);
router.get("/api/getUserFilters/:userId", getUserFilters);

module.exports = router;
