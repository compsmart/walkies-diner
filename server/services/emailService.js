import nodemailer from 'nodemailer';

function createTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: Number(SMTP_PORT || 587) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
}

export async function sendPasswordReset(toEmail, resetUrl) {
  const from = process.env.SMTP_FROM || 'noreply@walkiesdiner.co.uk';
  const transport = createTransport();
  if (!transport) {
    console.log(`[password-reset] No SMTP configured. Reset URL for ${toEmail}: ${resetUrl}`);
    return;
  }
  await transport.sendMail({
    from,
    to: toEmail,
    subject: 'Walkies Diner — reset your password',
    text: `Click the link below to reset your password (valid for 24 hours):\n\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
    html: `<p>Click the link below to reset your password (valid for 24 hours):</p>
           <p><a href="${resetUrl}">${resetUrl}</a></p>
           <p>If you did not request this, ignore this email.</p>`
  });
}
