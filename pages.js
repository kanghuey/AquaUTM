const express = require("express");
const path = require("path");

const router = express.Router();

/* =========================
   AUTH MIDDLEWARE
========================= */
function isAuthenticated(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  return res.redirect("/login");
}

function authorizeRole(role) {
  return (req, res, next) => {
    if (req.session.user.role === role) {
      return next();
    }
    return res.redirect("/login");
  };
}

/* =========================
   PUBLIC ROUTES
========================= */
router.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "views", "guest", "main", "index.html"));
});

router.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "views", "guest", "login", "login.html"));
});

router.get("/signup", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "views", "guest", "signup", "signup.html"));
});

router.get("/events", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "views", "guest", "events", "events.html"));
});

router.get("/forgot-password", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "views", "guest", "forgot-password", "forgot-password.html"));
});

router.get("/reset-password", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "views", "guest", "reset-password", "reset-password.html"));
});

router.get("/verify-2fa", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "views", "guest", "verify-2fa", "verify-2fa.html"));
});

/* =========================
   PROTECTED DASHBOARDS
========================= */
router.get(
  "/admin-dashboard",
  isAuthenticated,
  authorizeRole("admin"),
  (req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "views", "admin", "admin-dashboard.html"));
  }
);

router.get(
  "/athlete-dashboard",
  isAuthenticated,
  authorizeRole("athlete"),
  (req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "views", "athlete", "athlete-dashboard.html"));
  }
);

router.get(
  "/member-dashboard",
  isAuthenticated,
  authorizeRole("member"),
  (req, res) => {
    res.sendFile(path.join(__dirname, "..", "public", "views", "member", "member-dashboard.html"));
  }
);

module.exports = router;
