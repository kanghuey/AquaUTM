const sgMail = require('@sendgrid/mail');
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

async function sendMail(to, subject, html) {
  const msg = {
    to,
    from: process.env.EMAIL_USER || 'firdausshahrunnahar@gmail.com', // Use verified sender
    subject,
    html
  };
  return sgMail.send(msg);
}

module.exports = { sendMail };
