const verificationBaseUrl = process.env.API_URL || 'http://localhost:3003';

async function sendVerificationEmail(email, name, token) {
  const url = `${verificationBaseUrl}/auth/verify-email?token=${encodeURIComponent(token)}`;
  if (!process.env.RESEND_API_KEY) {
    console.info(`[email verification] ${email}: ${url}`);
    return { delivered: false, url };
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || 'PMOCSYS <onboarding@resend.dev>', to: [email], subject: 'Confirme seu acesso ao PMOCSYS', html: `<p>Ol?, ${name}.</p><p>Confirme seu e-mail para ativar o acesso:</p><p><a href="${url}">Confirmar meu e-mail</a></p>` }),
  });
  if (!response.ok) throw new Error(`verification_email_failed:${response.status}`);
  return { delivered: true };
}
module.exports = { sendVerificationEmail };
