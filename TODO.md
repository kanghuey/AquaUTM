# TODO: Convert AI Chatbot to Floating Widget in Athlete and Member Dashboards

## Tasks
- [x] Update chatbot.js to handle floating widget toggle and close functionality
- [x] Remove chatbot section from athlete-dashboard.html main content
- [x] Add floating chatbot widget to athlete-dashboard.html
- [x] Remove chatbot section from member-dashboard.html main content
- [x] Add floating chatbot widget to member-dashboard.html
- [x] Test floating widget integration in both dashboards

# TODO: Switch to SendGrid for all email sending

## Tasks
- [x] Remove unused auth.js file (used nodemailer)
- [x] Remove nodemailer from package.json
- [x] Run npm install to update package-lock.json
- [x] Add GET route for /reset-password to serve the reset form

# TODO: Fix session issues on Railway deployment

## Tasks
- [x] Remove password from session user object to avoid serialization issues
- [x] Improve session cookie settings for production (httpOnly, sameSite, maxAge)
- [x] Fix destructuring conflict in session assignment

# TODO: Implement missing dashboard and admin API routes

## Tasks
- [x] Create routes/dashboard.js with endpoints for upcoming events, announcements, stats, user activity, recent logs
- [x] Create routes/admin.js with endpoints for managing members, creating athletes
- [x] Mount the new routes in app.js with /api/dashboard and /api/admin prefixes
- [x] Fix bcrypt import to use bcryptjs

# TODO: Add time table view to athlete dashboard schedule

## Tasks
- [x] Add timeGridWeek view to FullCalendar in calendar.js for weekly time grid display
