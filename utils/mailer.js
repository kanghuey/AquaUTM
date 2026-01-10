const sgMail = require('@sendgrid/mail');

// Hardcode your SendGrid API key and sender email here
const SENDGRID_API_KEY = 'SG.f1KPFOznSpGW0B3GN0XtXw.J207fVjx0uVwcXgTHdzxOxXtTTskq5c7WXB3KnSWexoE';
const EMAIL_USER = 'firdausshahrunnahar@gmail.com'; // must be a verified sender in SendGrid

sgMail.setApiKey(SENDGRID_API_KEY);

async function sendMail(to, subject, htmlContent, textContent) {
  const msg = {
    to,
    from: EMAIL_USER,
    subject,
    html: htmlContent,
    text: textContent || htmlContent.replace(/<[^>]+>/g, ''), // fallback plain text
  };

  try {
    await sgMail.send(msg);
    console.log(`✅ Email sent to ${to}`);
  } catch (err) {
    console.error('❌ SendGrid error:', err.response ? err.response.body : err);
    throw err;
  }
}

module.exports = { sendMail };
