// utils/mailer.js
const sgMail = require('@sendgrid/mail');

// Hardcode your SendGrid API key here
sgMail.setApiKey('YOUR_SENDGRID_API_KEY'); // <-- replace with your key

async function sendMail(to, subject, htmlContent, textContent) {
  const msg = {
    to,
    from: 'firdausshahrunnahar@gmail.com', // verified sender
    subject,
    html: htmlContent,
    text: textContent || htmlContent.replace(/<[^>]+>/g, '')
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
