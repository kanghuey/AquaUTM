const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const path = require("path");
const db = require("../db");
const { sendMail } = require("../utils/mailer");

const router = express.Router();

/* =========================
   SIGNUP
========================= */
router.post("/signup", async (req, res) => {
  const { first_name, last_name, email, password, confirmPassword } = req.body;
  const role = "member";

  if (!first_name || !last_name || !email || !password || !confirmPassword) {
    return res.status(400).json({ success: false, message: "All fields are required." });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({ success: false, message: "Passwords do not match." });
  }

  try {
    const [existing] = await db.promise().query(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );

    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: "User already exists." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await db.promise().query(
      `INSERT INTO users 
       (first_name, last_name, email, password, role, twofa_enabled) 
       VALUES (?, ?, ?, ?, ?, 1)`,
      [first_name, last_name, email, hashedPassword, role]
    );

    console.log("✅ New user registered:", email);
    res.json({ success: true, message: "Signup successful!" });

  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ success: false, message: "Error registering user." });
  }
});

/* =========================
   LOGIN + 2FA
========================= */
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const ipAddress = req.headers["x-forwarded-for"] || req.socket.remoteAddress;
  const userAgent = req.headers["user-agent"];

  try {
    const [rows] = await db.promise().query(
      "SELECT * FROM users WHERE email = ?",
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: "Email not found." });
    }

    const user = rows[0];
    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({ success: false, message: "Incorrect password." });
    }

    // 2FA
    if (user.twofa_enabled) {
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await db.promise().query(
        "INSERT INTO verification_codes (user_id, email, code, expires_at) VALUES (?, ?, ?, ?)",
        [user.id, email, code, expiresAt]
      );

      await sendMail(
        email,
        "Your 2FA Code",
        `<p>Your verification code is <strong>${code}</strong>. It expires in 10 minutes.</p>`
      );

      return res.json({
        success: true,
        redirectUrl: `/verify-2fa?email=${encodeURIComponent(email)}`
      });
    }

    // Login without 2FA
    await db.promise().query(
      "INSERT INTO login_logs (user_id, email, ip_address, user_agent) VALUES (?, ?, ?, ?)",
      [user.id, email, ipAddress, userAgent]
    );

    const userWithoutPassword = { ...user };
    delete userWithoutPassword.password;

    req.session.user = userWithoutPassword;

    const dashboard =
      user.role === "admin"
        ? "/admin-dashboard"
        : user.role === "athlete"
        ? "/athlete-dashboard"
        : "/member-dashboard";

    res.json({ success: true, redirectUrl: dashboard });

  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

/* =========================
   VERIFY 2FA
========================= */
router.post("/verify-2fa", async (req, res) => {
  const { email, code } = req.body;
  const ipAddress = req.headers["x-forwarded-for"] || req.socket.remoteAddress;
  const userAgent = req.headers["user-agent"];

  try {
    const [codes] = await db.promise().query(
      `SELECT * FROM verification_codes 
       WHERE email = ? AND code = ? AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [email, code]
    );

    if (codes.length === 0) {
      return res.status(400).json({ success: false, message: "Invalid or expired code." });
    }

    const verification = codes[0];

    await db.promise().query(
      "DELETE FROM verification_codes WHERE id = ?",
      [verification.id]
    );

    const [users] = await db.promise().query(
      "SELECT * FROM users WHERE id = ?",
      [verification.user_id]
    );

    const user = users[0];

    await db.promise().query(
      "INSERT INTO login_logs (user_id, email, ip_address, user_agent) VALUES (?, ?, ?, ?)",
      [user.id, email, ipAddress, userAgent]
    );

    const userWithoutPassword = { ...user };
    delete userWithoutPassword.password;

    req.session.user = userWithoutPassword;

    const dashboard =
      user.role === "admin"
        ? "/admin-dashboard"
        : user.role === "athlete"
        ? "/athlete-dashboard"
        : "/member-dashboard";

    res.json({ success: true, redirectUrl: dashboard });

  } catch (err) {
    console.error("2FA error:", err);
    res.status(500).json({ success: false, message: "Verification failed." });
  }
});

/* =========================
   FORGOT PASSWORD
========================= */
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;

  try {
    const [rows] = await db.promise().query(
      "SELECT * FROM users WHERE email = ?",
      [email]
    );

    if (rows.length === 0) {
      return res.json({ success: true });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await db.promise().query(
      "INSERT INTO password_resets (user_id, email, token, expires_at) VALUES (?, ?, ?, ?)",
      [rows[0].id, email, token, expiresAt]
    );

    const baseUrl = process.env.BASE_URL || "https://aqua-utm-production.up.railway.app";
    const resetLink = `${baseUrl}/reset-password?token=${token}`;

    await sendMail(
      email,
      "Password Reset",
      `<p>Reset your password <a href="${resetLink}">here</a>. Link expires in 1 hour.</p>`
    );

    res.json({ success: true });

  } catch (err) {
    console.error("Forgot password error:", err);
    res.status(500).json({ success: false });
  }
});

/* =========================
   RESET PASSWORD
========================= */
router.post("/reset-password", async (req, res) => {
  const { token, password, confirmPassword } = req.body;

  if (password !== confirmPassword) {
    return res.status(400).send("Passwords do not match.");
  }

  try {
    const [rows] = await db.promise().query(
      "SELECT * FROM password_resets WHERE token = ? AND expires_at > NOW()",
      [token]
    );

    if (rows.length === 0) {
      return res.status(400).send("Invalid or expired token.");
    }

    const hashed = await bcrypt.hash(password, 10);

    await db.promise().query(
      "UPDATE users SET password = ? WHERE id = ?",
      [hashed, rows[0].user_id]
    );

    await db.promise().query(
      "DELETE FROM password_resets WHERE id = ?",
      [rows[0].id]
    );

    res.sendFile(
      path.join(__dirname, "..", "public", "views", "guest", "reset-password", "reset-success.html")
    );

  } catch (err) {
    console.error("Reset error:", err);
    res.status(500).send("Reset failed.");
  }
});

/* =========================
   ENABLE 2FA
========================= */
router.post("/enable-2fa", async (req, res) => {
  if (!req.session.user) {
    return res.status(401).send("Unauthorized");
  }

  try {
    await db.promise().query(
      "UPDATE users SET twofa_enabled = TRUE WHERE id = ?",
      [req.session.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error("Enable 2FA error:", err);
    res.status(500).send("Error enabling 2FA.");
  }
});

/* =========================
   LOGOUT
========================= */
router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});

/* =========================
   CURRENT USER
========================= */
router.get("/me", (req, res) => {
  if (req.session.user) {
    res.json({
      role: req.session.user.role,
      name: req.session.user.first_name
    });
  } else {
    res.json({ role: "guest" });
  }
});

module.exports = router;
