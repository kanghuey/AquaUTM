const sgMail = require('@sendgrid/mail');
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

async function sendMail(to, subject, htmlContent, textContent) {
  const msg = {
    to,
    from: process.env.EMAIL_USER || 'firdausshahrunnahar@gmail.com', // verified sender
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
