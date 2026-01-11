const express = require("express");
const db = require("../db");

const router = express.Router();

// Middleware to check if user is authenticated
function isAuthenticated(req, res, next) {
  if (req.session.user) {
    return next();
  }
  return res.status(401).json({ error: 'Please log in' });
}

// Submit feedback
router.post("/submit", isAuthenticated, async (req, res) => {
  const { message } = req.body;
  const userId = req.session.user.id;

  if (!message || message.trim() === "") {
    return res.status(400).json({ error: "Message is required" });
  }

  try {
    await db.promise().query(
      "INSERT INTO feedback (user_id, message) VALUES (?, ?)",
      [userId, message.trim()]
    );

    res.json({ success: true, message: "Feedback submitted successfully" });
  } catch (err) {
    console.error("Error submitting feedback:", err);
    res.status(500).json({ error: "Failed to submit feedback" });
  }
});

module.exports = router;
