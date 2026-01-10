const express = require("express");
const db = require("../db");

const router = express.Router();

// Middleware to check authentication
function isAuthenticated(req, res, next) {
  if (req.session.user) {
    return next();
  }
  return res.status(401).json({ error: 'Please log in' });
}

// Get upcoming events for dashboard
router.get("/upcoming", isAuthenticated, async (req, res) => {
  const userRole = req.session.user.role;

  try {
    const [events] = await db.promise().query(`
      SELECT id, title, DATE_FORMAT(start_date, '%Y-%m-%dT%H:%i:%s') AS start, DATE_FORMAT(end_date, '%Y-%m-%dT%H:%i:%s') AS end,
             target_role AS role, type, instructor, location, description
      FROM schedules
      WHERE start_date >= NOW()
        AND (target_role = ? OR target_role = 'all')
      ORDER BY start_date ASC
      LIMIT 5
    `, [userRole]);

    res.json(events);
  } catch (err) {
    console.error("Error fetching upcoming events:", err);
    res.status(500).json({ error: "Failed to load upcoming events" });
  }
});

// Get latest announcement for dashboard
router.get("/announcement", isAuthenticated, async (req, res) => {
  const userRole = req.session.user.role;

  try {
    const [announcements] = await db.promise().query(`
      SELECT id, title, content, created_at
      FROM announcements
      WHERE target_role = 'all' OR target_role = ?
      ORDER BY created_at DESC
      LIMIT 1
    `, [userRole]);

    res.json(announcements[0] || null);
  } catch (err) {
    console.error("Error fetching latest announcement:", err);
    res.status(500).json({ error: "Failed to load announcement" });
  }
});

// Get dashboard stats
router.get("/stats", isAuthenticated, async (req, res) => {
  try {
    // Total users
    const [totalUsersResult] = await db.promise().query("SELECT COUNT(*) as count FROM users");
    const totalUsers = totalUsersResult[0].count;

    // Active today (users who logged in today)
    const [activeTodayResult] = await db.promise().query(`
      SELECT COUNT(DISTINCT user_id) as count
      FROM login_logs
      WHERE DATE(login_time) = CURDATE()
    `);
    const activeToday = activeTodayResult[0].count;

    // New users this month
    const [newMonthResult] = await db.promise().query(`
      SELECT COUNT(*) as count
      FROM users
      WHERE MONTH(created_at) = MONTH(CURDATE())
        AND YEAR(created_at) = YEAR(CURDATE())
    `);
    const newMonth = newMonthResult[0].count;

    // Total announcements
    const [announcementsResult] = await db.promise().query("SELECT COUNT(*) as count FROM announcements");
    const announcements = announcementsResult[0].count;

    res.json({
      totalUsers,
      activeToday,
      newMonth,
      announcements
    });
  } catch (err) {
    console.error("Error fetching dashboard stats:", err);
    res.status(500).json({ error: "Failed to load stats" });
  }
});

// Get user activity chart data
router.get("/user-activity", isAuthenticated, async (req, res) => {
  try {
    const [activity] = await db.promise().query(`
      SELECT DATE(login_time) as date, COUNT(*) as count
      FROM login_logs
      WHERE login_time >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
      GROUP BY DATE(login_time)
      ORDER BY date ASC
    `);

    res.json(activity);
  } catch (err) {
    console.error("Error fetching user activity:", err);
    res.status(500).json({ error: "Failed to load user activity" });
  }
});

// Get recent logs
router.get("/recent-logs", isAuthenticated, async (req, res) => {
  try {
    const [logs] = await db.promise().query(`
      SELECT ll.login_time, u.first_name, u.last_name, ll.ip_address
      FROM login_logs ll
      JOIN users u ON ll.user_id = u.id
      ORDER BY ll.login_time DESC
      LIMIT 10
    `);

    res.json(logs);
  } catch (err) {
    console.error("Error fetching recent logs:", err);
    res.status(500).json({ error: "Failed to load recent logs" });
  }
});

module.exports = router;
