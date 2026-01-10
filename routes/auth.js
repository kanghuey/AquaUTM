const express = require("express");
const crypto = require("crypto");
const db = require("../db");
const { sendMail } = require("../utils/mailer"); // uses SendGrid
const router = express.Router();

/* =========================
   FORGOT PASSWORD
========================= */
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ success: false, message: "Email is required." });
  }

  try {
    const [rows] = await db.promise().query(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );

    // Always respond with success to prevent email enumeration
    if (rows.length === 0) {
      return res.json({
        success: true,
        message: "If an account with that email exists, a reset link has been sent."
      });
    }

    const userId = rows[0].id;
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await db.promise().query(
      "INSERT INTO password_resets (user_id, email, token, expires_at) VALUES (?, ?, ?, ?)",
      [userId, email, token, expiresAt]
    );

    const baseUrl = process.env.BASE_URL || "https://aqua-utm-production.up.railway.app";
    const resetLink = `${baseUrl}/reset-password?token=${token}`;

    // Send email using SendGrid
    await sendMail(
      email,
      "AquaUTM Password Reset",
      `<p>Click <a href="${resetLink}">here</a> to reset your password.</p>
       <p>This link will expire in 1 hour.</p>`
    );

    res.json({
      success: true,
      message: "If an account with that email exists, a reset link has been sent."
    });

  } catch (err) {
    console.error("Forgot password error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to send reset email. Please try again later."
    });
  }
});

/* =========================
   RESET PASSWORD
========================= */
router.post("/reset-password", async (req, res) => {
  const { token, password, confirmPassword } = req.body;

  if (!token || !password || !confirmPassword) {
    return res.status(400).json({ success: false, message: "All fields are required." });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({ success: false, message: "Passwords do not match." });
  }

  try {
    const [rows] = await db.promise().query(
      "SELECT * FROM password_resets WHERE token = ? AND expires_at > NOW()",
      [token]
    );

    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: "Invalid or expired token." });
    }

    const reset = rows[0];
    const bcrypt = require("bcryptjs");
    const hashedPassword = await bcrypt.hash(password, 10);

    await db.promise().query(
      "UPDATE users SET password = ? WHERE id = ?",
      [hashedPassword, reset.user_id]
    );

    await db.promise().query(
      "DELETE FROM password_resets WHERE id = ?",
      [reset.id]
    );

    res.json({ success: true, message: "Password reset successful! You can now log in." });

  } catch (err) {
    console.error("Reset password error:", err);
    res.status(500).json({ success: false, message: "Password reset failed." });
  }
});

module.exports = router;
