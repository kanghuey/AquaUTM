require('dotenv').config();


const express = require("express");
const path = require("path");
const session = require("express-session");
const RedisStore = require('connect-redis').default;
const redis = require('redis');
const cors = require("cors");

const { sendMail } = require("./utils/mailer");
const db = require("./db");

const app = express();

/* =========================
   RAILWAY REQUIRED SETTING
========================= */
app.set("trust proxy", 1);

/* =========================
   REDIS SESSION STORE
========================= */
let sessionStore;

if (process.env.REDIS_URL) {
  const redisClient = redis.createClient({
    url: process.env.REDIS_URL
  });

  redisClient.on("error", (err) => {
    console.error("❌ Redis error:", err);
  });

  redisClient.connect().then(() => {
    console.log("✅ Redis connected");
  }).catch(console.error);

  sessionStore = new RedisStore({ client: redisClient });
} else {
  console.log("⚠️ Using MemoryStore (LOCAL ONLY)");
  sessionStore = undefined;
}

/* =========================
   MIDDLEWARE
========================= */
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use(cors({
  origin: true,
  credentials: true
}));

/* =========================
   SESSION CONFIG (FIXED)
========================= */
app.use(session({
  name: "sessionId",
  secret: process.env.SESSION_SECRET || "your-secret-key",
  resave: false,
  saveUninitialized: false,
  store: sessionStore,
  cookie: {
    secure: true,        // REQUIRED on Railway
    httpOnly: true,
    sameSite: "none",    // REQUIRED for HTTPS + cross-domain
    maxAge: 24 * 60 * 60 * 1000
  }
}));

app.use(express.static(path.join(__dirname, "")));

/* =========================
   AUTH MIDDLEWARE
========================= */
function isAuthenticated(req, res, next) {
  console.log('--- Auth Check ---');
  console.log('Session ID:', req.sessionID);
  console.log('Session User Data:', req.session.user);

  if (req.session.user) {
    return next();
  }

  return res.status(401).json({ error: 'Please log in' });
}

function isAdmin(req, res, next) {
  if (req.session.user && req.session.user.role === "admin") {
    return next();
  }
  return res.status(403).json({ error: "Admin access required" });
}

/* =========================
   ROUTES
========================= */
const pagesRouter = require("./routes/pages");
const authRouter = require("./routes/auth");
const profileRoutes = require("./routes/profile");
const announcementRoutes = require("./routes/announcements");
const tournamentRoutes = require("./routes/tournaments");
const chatbotRoutes = require("./routes/chatbot");
const dashboardRoutes = require("./routes/dashboard");
const adminRoutes = require("./routes/admin");
const feedbackRoutes = require("./routes/feedback");

/* ----- PUBLIC / AUTH ----- */
app.use("/", pagesRouter);
app.use("/", authRouter);

/* ----- PROTECTED APIs ----- */
app.use(announcementRoutes);
app.use("/profile", profileRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/tournaments", tournamentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/feedback", feedbackRoutes);

/* =========================
   EVENTS
========================= */
app.get('/api/events', isAuthenticated, async (req, res) => {
  const userRole = req.session.user.role;
  let query = '';
  let params = [];

  if (userRole === 'admin') {
    query = `
      SELECT id, title, DATE_FORMAT(start_date, '%Y-%m-%dT%H:%i:%s') AS start, DATE_FORMAT(end_date, '%Y-%m-%dT%H:%i:%s') AS end,
      target_role AS role, type, instructor, location, description
      FROM schedules
    `;
  } else {
    query = `
      SELECT id, title, DATE_FORMAT(start_date, '%Y-%m-%dT%H:%i:%s') AS start, DATE_FORMAT(end_date, '%Y-%m-%dT%H:%i:%s') AS end,
      target_role AS role, type, instructor, location, description
      FROM schedules
      WHERE target_role = ? OR target_role = 'all'
    `;
    params = [userRole];
  }

  const [results] = await db.promise().query(query, params);
  res.json(results);
});

// Get single event
app.get('/api/events/:id', isAuthenticated, async (req, res) => {
  const eventId = req.params.id;
  const userRole = req.session.user.role;

  try {
    const [results] = await db.promise().query(`
      SELECT id, title, DATE_FORMAT(start_date, '%Y-%m-%dT%H:%i:%s') AS start, DATE_FORMAT(end_date, '%Y-%m-%dT%H:%i:%s') AS end,
             target_role AS role, type, instructor, location, description
      FROM schedules
      WHERE id = ? AND (target_role = ? OR target_role = 'all')
    `, [eventId, userRole]);

    if (results.length === 0) {
      return res.status(404).json({ error: 'Event not found or access denied' });
    }

    const event = results[0];
    if (event.type === 'class') {
      event.extendedProps = {
        type: event.type,
        instructor: event.instructor,
        location: event.location,
        description: event.description
      };
    }

    res.json(event);
  } catch (err) {
    console.error('Error fetching event:', err);
    res.status(500).json({ error: 'Failed to load event' });
  }
});

// Create event
app.post('/api/events', isAuthenticated, isAdmin, async (req, res) => {
  const { title, start_date, end_date, event_role, type, instructor, location, description } = req.body;

  if (!title || !start_date || !event_role) {
    return res.status(400).json({ success: false, message: 'Title, start date, and target role are required.' });
  }

  if (!['all', 'member', 'athlete'].includes(event_role)) {
    return res.status(400).json({ success: false, message: 'Invalid target role.' });
  }

  if (type && !['event', 'class'].includes(type)) {
    return res.status(400).json({ success: false, message: 'Invalid event type.' });
  }

  try {
    const query = `
      INSERT INTO schedules (title, start_date, end_date, target_role, type, instructor, location, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const params = [title, start_date, end_date || null, event_role, type || 'event', instructor || null, location || null, description || null];

    await db.promise().query(query, params);
    res.json({ success: true });
  } catch (err) {
    console.error('Error creating event:', err);
    res.status(500).json({ success: false, message: 'Failed to create event.' });
  }
});

// Update event
app.put('/api/events/:id', isAuthenticated, isAdmin, async (req, res) => {
  const eventId = req.params.id;
  const { title, start_date, end_date, event_role, type, instructor, location, description } = req.body;

  if (!title || !start_date || !event_role) {
    return res.status(400).json({ success: false, message: 'Title, start date, and target role are required.' });
  }

  if (!['all', 'member', 'athlete'].includes(event_role)) {
    return res.status(400).json({ success: false, message: 'Invalid target role.' });
  }

  if (type && !['event', 'class'].includes(type)) {
    return res.status(400).json({ success: false, message: 'Invalid event type.' });
  }

  try {
    const query = `
      UPDATE schedules
      SET title = ?, start_date = ?, end_date = ?, target_role = ?, type = ?, instructor = ?, location = ?, description = ?
      WHERE id = ?
    `;
    const params = [title, start_date, end_date || null, event_role, type || 'event', instructor || null, location || null, description || null, eventId];

    const [result] = await db.promise().query(query, params);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Error updating event:', err);
    res.status(500).json({ success: false, message: 'Failed to update event.' });
  }
});

// Delete event
app.delete('/api/events/:id', isAuthenticated, isAdmin, async (req, res) => {
  const eventId = req.params.id;

  try {
    const query = 'DELETE FROM schedules WHERE id = ?';
    const [result] = await db.promise().query(query, [eventId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting event:', err);
    res.status(500).json({ success: false, message: 'Failed to delete event.' });
  }
});

/* =========================
   DASHBOARD
========================= */
app.get('/me', isAuthenticated, (req, res) => {
  res.json({
    name: req.session.user.first_name,
    role: req.session.user.role
  });
});

/* =========================
   SERVER START
========================= */
const port = process.env.PORT || 5000;
app.listen(port, () => {
  console.log(`🚀 Server running on port ${port}`);
});
