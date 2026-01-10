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

/* =========================
   EVENTS
========================= */
app.get('/api/events', isAuthenticated, async (req, res) => {
  const userRole = req.session.user.role;
  let query = '';
  let params = [];

  if (userRole === 'admin') {
    query = `
      SELECT id, title, start_date AS start, end_date AS end,
      target_role AS role, type, instructor, location, description
      FROM schedules
    `;
  } else {
    query = `
      SELECT id, title, start_date AS start, end_date AS end,
      target_role AS role, type, instructor, location, description
      FROM schedules
      WHERE target_role = ? OR target_role = 'all'
    `;
    params = [userRole];
  }

  const [results] = await db.promise().query(query, params);
  res.json(results);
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
