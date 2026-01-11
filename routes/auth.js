const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const path = require("path");
const db = require("../db");
const { sendMail } = require("../utils/mailer");
const { isStrongPassword } = require("../utils/validate");

const router = express.Router();

/* ====== SIGNUP ====== */
router.post("/signup", async (req, res) => {
  const { first_name, last_name, email, password, confirmPassword } = req.body;
  if (!first_name || !last_name || !email || !password || !confirmPassword) {
    return res.status(400).json({ success: false, message: "All fields required." });
  }
  if (password !== confirmPassword) return res.status(400).json({ success: false, message: "Passwords do not match." });

  if (!isStrongPassword(password)) {
    return res.status(400).json({ 
        success: false, 
        message: "Password must be at least 8 characters and include uppercase, lowercase, numbers, and symbols." 
    });
  }

  try {
    const [existing] = await db.promise().query("SELECT id FROM users WHERE email = ?", [email]);
    if (existing.length) return res.status(400).json({ success: false, message: "User exists." });

    const hashed = await bcrypt.hash(password, 10);
    await db.promise().query(
      "INSERT INTO users (first_name, last_name, email, password, role, twofa_enabled) VALUES (?, ?, ?, ?, ?, 1)",
      [first_name, last_name, email, hashed, "member"]
    );
    res.json({ success: true, message: "Signup successful!" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

/* ====== LOGIN ====== */
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress;
  const ua = req.headers["user-agent"];

  try {
    const [users] = await db.promise().query("SELECT * FROM users WHERE email = ?", [email]);
    if (!users.length) return res.status(401).json({ success: false, message: "Email not found." });

    const user = users[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ success: false, message: "Incorrect password." });

    if (user.twofa_enabled) {
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await db.promise().query("INSERT INTO verification_codes (user_id, email, code, expires_at) VALUES (?, ?, ?, ?)", [user.id, email, code, expiresAt]);

      await sendMail(email, "Your 2FA Code", `<p>Your 2FA code is: <strong>${code}</strong></p>`);
      return res.json({ success: true, redirectUrl: `/verify-2fa?email=${encodeURIComponent(email)}` });
    }

    await db.promise().query("INSERT INTO login_logs (user_id, email, ip_address, user_agent) VALUES (?, ?, ?, ?)", [user.id, email, ip, ua]);
    req.session.user = { id: user.id, email: user.email, role: user.role, first_name: user.first_name };

    const dashboard = user.role === "admin" ? "/admin-dashboard" : user.role === "athlete" ? "/athlete-dashboard" : "/member-dashboard";
    res.json({ success: true, redirectUrl: dashboard });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

/* ====== VERIFY 2FA ====== */
router.post("/verify-2fa", async (req, res) => {
  const { email, code } = req.body;
  const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress;
  const ua = req.headers["user-agent"];

  try {
    const [codes] = await db.promise().query(
      "SELECT * FROM verification_codes WHERE email=? AND code=? AND expires_at>NOW() ORDER BY created_at DESC LIMIT 1",
      [email, code]
    );
    if (!codes.length) return res.status(400).json({ success: false, message: "Invalid or expired code." });

    const verification = codes[0];
    await db.promise().query("DELETE FROM verification_codes WHERE id=?", [verification.id]);

    const [users] = await db.promise().query("SELECT * FROM users WHERE id=?", [verification.user_id]);
    const user = users[0];

    await db.promise().query("INSERT INTO login_logs (user_id, email, ip_address, user_agent) VALUES (?, ?, ?, ?)", [user.id, email, ip, ua]);
    req.session.user = { id: user.id, email: user.email, role: user.role, first_name: user.first_name };

    const dashboard = user.role === "admin" ? "/admin-dashboard" : user.role === "athlete" ? "/athlete-dashboard" : "/member-dashboard";
    res.json({ success: true, redirectUrl: dashboard });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

/* ====== FORGOT PASSWORD ====== */
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;

  try {
    const [users] = await db.promise().query("SELECT * FROM users WHERE email=?", [email]);
    if (!users.length) return res.json({ success: true, message: "If account exists, reset link sent." });

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await db.promise().query("INSERT INTO password_resets (user_id, email, token, expires_at) VALUES (?, ?, ?, ?)", [users[0].id, email, token, expiresAt]);

    const baseUrl = "https://aqua-utm-production.up.railway.app";
    const resetLink = `${baseUrl}/reset-password?token=${token}`;
    await sendMail(email, "Password Reset", `<p>Reset your password <a href="${resetLink}">here</a>. Link expires in 1 hour.</p>`);

    res.json({ success: true, message: "If account exists, reset link sent." });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

/* ====== RESET PASSWORD ====== */
router.post("/reset-password", async (req, res) => {
  const { token, password, confirmPassword } = req.body;
  if (password !== confirmPassword) return res.status(400).json({ success: false, message: "Passwords do not match." });

  if (!isStrongPassword(password)) {
    return res.status(400).json({ success: false, message: "New password is too weak." });
  }

  try {
    const [rows] = await db.promise().query("SELECT * FROM password_resets WHERE token=? AND expires_at>NOW()", [token]);
    if (!rows.length) return res.status(400).json({ success: false, message: "Invalid or expired token." });

    const hashed = await bcrypt.hash(password, 10);
    await db.promise().query("UPDATE users SET password=? WHERE id=?", [hashed, rows[0].user_id]);
    await db.promise().query("DELETE FROM password_resets WHERE id=?", [rows[0].id]);

    res.json({ success: true, message: "Password reset successful." });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

/* ====== LOGOUT ====== */
router.post("/logout", (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error("Logout error:", err);
      return res.status(500).send("Could not log out.");
    }
    res.redirect('/login');
  });
});

module.exports = router;
