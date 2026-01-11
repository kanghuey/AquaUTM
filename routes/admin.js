const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db");
const { sendMail } = require("../utils/mailer");

const router = express.Router();

// Middleware to check admin role
function isAdmin(req, res, next) {
  if (req.session.user && req.session.user.role === "admin") {
    return next();
  }
  return res.status(403).json({ error: "Admin access required" });
}

// Get all members
router.get("/members", isAdmin, async (req, res) => {
  try {
    const [members] = await db.promise().query(`
      SELECT id, first_name, last_name, email, role, created_at
      FROM users
      ORDER BY created_at DESC
    `);

    res.json(members);
  } catch (err) {
    console.error("Error fetching members:", err);
    res.status(500).json({ error: "Failed to load members" });
  }
});

// Update member role
router.put("/members/:id/role", isAdmin, async (req, res) => {
  const { role } = req.body;
  const userId = req.params.id;

  if (!["admin", "member", "athlete"].includes(role)) {
    return res.status(400).json({ error: "Invalid role" });
  }

  try {
    await db.promise().query(
      "UPDATE users SET role = ? WHERE id = ?",
      [role, userId]
    );

    res.json({ success: true });
  } catch (err) {
    console.error("Error updating role:", err);
    res.status(500).json({ error: "Failed to update role" });
  }
});

// Delete member
router.delete("/members/:id", isAdmin, async (req, res) => {
  const userId = req.params.id;

  try {
    await db.promise().query("DELETE FROM users WHERE id = ?", [userId]);
    res.json({ success: true });
  } catch (err) {
    console.error("Error deleting member:", err);
    res.status(500).json({ error: "Failed to delete member" });
  }
});

// Create athlete account
router.post("/create-athlete", isAdmin, async (req, res) => {
  const { first_name, last_name, email, password } = req.body;

  if (!first_name || !last_name || !email || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    // Check if email exists
    const [existing] = await db.promise().query(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );

    if (existing.length > 0) {
      return res.status(400).json({ message: "Email already exists" });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert new athlete
    await db.promise().query(
      "INSERT INTO users (first_name, last_name, email, password, role) VALUES (?, ?, ?, ?, 'athlete')",
      [first_name, last_name, email, hashedPassword]
    );

    // Send welcome email
    const welcomeHTML = `
      <h2>Welcome to AquaUTM!</h2>
      <p>Dear ${first_name} ${last_name},</p>
      <p>Your athlete account has been created successfully.</p>
      <p>You can now log in with your email: ${email}</p>
      <p>Please change your password after first login.</p>
    `;

    await sendMail(email, "Welcome to AquaUTM", welcomeHTML);

    res.json({ success: true, message: "Athlete account created successfully" });
  } catch (err) {
    console.error("Error creating athlete:", err);
    res.status(500).json({ message: "Failed to create athlete account" });
  }
});

// Get all feedback
router.get("/feedback", isAdmin, async (req, res) => {
  try {
    const [feedback] = await db.promise().query(`
      SELECT f.id, f.message, f.created_at,
             CONCAT(u.first_name, ' ', u.last_name) as user_name,
             u.role,
             DATE_FORMAT(f.created_at, '%Y-%m-%d %H:%i') as date
      FROM feedback f
      JOIN users u ON f.user_id = u.id
      ORDER BY f.created_at DESC
    `);

    res.json(feedback);
  } catch (err) {
    console.error("Error fetching feedback:", err);
    res.status(500).json({ error: "Failed to load feedback" });
  }
});

// Delete feedback
router.delete("/feedback/:id", isAdmin, async (req, res) => {
  const feedbackId = req.params.id;

  try {
    await db.promise().query("DELETE FROM feedback WHERE id = ?", [feedbackId]);
    res.json({ success: true });
  } catch (err) {
    console.error("Error deleting feedback:", err);
    res.status(500).json({ error: "Failed to delete feedback" });
  }
});

module.exports = router;
