const crypto = require('node:crypto');
const { google } = require('googleapis');
const { pool } = require('./db');
const { fullAdmin } = require('./access');
const { signToken, verifyToken } = require('./security');

const scope = ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/userinfo.email'];
const redirectUri = () => process.env.GMAIL_REDIRECT_URI || 'http://localhost:3003/auth/google/callback';
const webBaseUrl = () => process.env.WEB_BASE_URL || 'http://localhost:4173';

function config() {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const key = process.env.GMAIL_TOKEN_ENCRYPTION_KEY;
  if (!clientId || !clientSecret || !key) throw new Error('gmail_not_configured');
  const encryptionKey = Buffer.from(key, 'base64');
  if (encryptionKey.length !== 32) throw new Error('gmail_invalid_encryption_key');
  return { clientId, clientSecret, encryptionKey };
}

function client() {
  const settings = config();
  return new google.auth.OAuth2(settings.clientId, settings.clientSecret, redirectUri());
}

function encrypt(value) {
  const { encryptionKey } = config();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}

function decrypt(value) {
  const { encryptionKey } = config();
  const raw = Buffer.from(value, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

function json(response, status, body, request) {
  const origin = ['http://localhost:4173', 'http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request.headers.origin : 'http://localhost:4173';
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' });
  response.end(JSON.stringify(body));
}

function emailContent({ sender, to, subject, html, attachment }) {
  const cleanHeader = (value) => String(value || '').replace(/[\r\n]/g, ' ');
  const encodedSubject = `=?UTF-8?B?${Buffer.from(cleanHeader(subject)).toString('base64')}?=`;
  const headers = [`From: PMOCSYS <${cleanHeader(sender)}>`, `To: ${cleanHeader(to)}`, `Subject: ${encodedSubject}`, 'MIME-Version: 1.0'];
  let message;
  if (attachment) {
    const boundary = `pmocsys_${crypto.randomBytes(12).toString('hex')}`;
    const encoded = Buffer.from(attachment.content).toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
    message = [...headers, `Content-Type: multipart/mixed; boundary="${boundary}"`, '', `--${boundary}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: 8bit', '', html || '<p>Segue o PMOC assinado.</p>', `--${boundary}`, `Content-Type: ${cleanHeader(attachment.contentType || 'application/pdf')}; name="${cleanHeader(attachment.filename)}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${cleanHeader(attachment.filename)}"`, '', encoded, `--${boundary}--`].join('\r\n');
  } else message = [...headers, 'Content-Type: text/html; charset=UTF-8', '', html].join('\r\n');
  return Buffer.from(message).toString('base64url');
}

async function sendGmailEmail(companyId, payload) {
  const integration = (await pool.query('SELECT sender_email, refresh_token_encrypted FROM company_email_integrations WHERE company_id=$1 AND provider=$2', [companyId, 'gmail'])).rows[0];
  if (!integration) throw new Error('gmail_not_connected');
  const oauth = client();
  oauth.setCredentials({ refresh_token: decrypt(integration.refresh_token_encrypted) });
  await google.gmail({ version: 'v1', auth: oauth }).users.messages.send({ userId: 'me', requestBody: { raw: emailContent({ sender: integration.sender_email, ...payload }) } });
}

async function sendVerificationEmail(companyId, email, name, token) {
  const url = `${process.env.API_URL || 'http://localhost:3003'}/auth/verify-email?token=${encodeURIComponent(token)}`;
  await sendGmailEmail(companyId, { to: email, subject: 'Confirme seu acesso ao PMOCSYS', html: `<p>Olá, ${name}.</p><p>Confirme seu e-mail para ativar o acesso:</p><p><a href="${url}">Confirmar meu e-mail</a></p>` });
}

async function sendRobotEvidenceEmail(companyId, { orderId, code, uploadUrl }) {
  const integration = (await pool.query(
    "SELECT sender_email FROM company_email_integrations WHERE company_id=$1 AND provider='gmail'",
    [companyId],
  )).rows[0];
  if (!integration) throw new Error('gmail_not_connected');
  await sendGmailEmail(companyId, {
    to: integration.sender_email,
    subject: `PMOCSYS: evidências do robô da O.S. ${Number(orderId)}`,
    html: `<p>O link para enviar as fotos e o vídeo do robô da O.S. ${Number(orderId)} foi criado.</p><p>Código: ${code}</p><p><a href="${uploadUrl}">Enviar evidências do robô</a></p>`,
  });
}

async function sendUelCancellationEmail(companyId, { requestNumber, year, requesterName, requesterEmail }) {
  const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const identity = `${escapeHtml(requestNumber || 'não identificado')}/${escapeHtml(year || '')}`;
  const name = escapeHtml(requesterName || 'solicitante');
  await sendGmailEmail(companyId, {
    to: requesterEmail,
    subject: `PMOCSYS: solicitação UEL ${requestNumber || ''}/${year || ''} cancelada`,
    html: `<p>Olá, ${name}.</p><p>A solicitação UEL <strong>${identity}</strong> foi cancelada por erro ou falta de dados no preenchimento.</p><p>Ao abrir uma nova solicitação no SistemasHU, comece a descrição com <strong>Ar condicionado</strong> e informe com clareza o serviço solicitado.</p><p>Use o Tipo 22 para instalação de condicionador de ar. Para corretiva, use o Tipo 223 e informe o número FUEL ou QR Code do equipamento.</p><p>Em caso de dúvida, fale com o setor responsável antes de enviar uma nova solicitação.</p>`,
  });
}

async function handleGmailEmail(request, response, user, url) {
  if (request.method === 'GET' && url.pathname === '/auth/google/callback') {
    try {
      const stateValue = url.searchParams.get('state');
      const state = verifyToken(stateValue);
      const code = url.searchParams.get('code');
      if (!state?.gmailConnect || !state.companyId || !state.userId || !code) {
        console.error('gmail oauth callback invalid state', { hasState: Boolean(stateValue), verified: Boolean(state), hasCode: Boolean(code), gmailConnect: Boolean(state?.gmailConnect), hasCompany: Boolean(state?.companyId), hasUser: Boolean(state?.userId) });
        throw new Error('gmail_invalid_state');
      }
      const oauth = client();
      const { tokens } = await oauth.getToken(code);
      if (!tokens.refresh_token) throw new Error('gmail_refresh_token_missing');
      oauth.setCredentials(tokens);
      const profile = await google.oauth2({ version: 'v2', auth: oauth }).userinfo.get();
      const sender = String(profile.data.email || '').toLowerCase();
      if (!sender.endsWith('@uel.br')) throw new Error('gmail_sender_not_institutional');
      await pool.query(`INSERT INTO company_email_integrations (company_id, provider, sender_email, refresh_token_encrypted, connected_by_user_id)
        VALUES ($1, 'gmail', $2, $3, $4)
        ON CONFLICT (company_id) DO UPDATE SET sender_email=EXCLUDED.sender_email, refresh_token_encrypted=EXCLUDED.refresh_token_encrypted, connected_by_user_id=EXCLUDED.connected_by_user_id, connected_at=now(), updated_at=now()`, [state.companyId, sender, encrypt(tokens.refresh_token), state.userId]);
      response.writeHead(302, { location: `${webBaseUrl()}/usuarios.html?gmail=connected` });
      return response.end();
    } catch (error) {
      console.error('gmail oauth callback failed', error.message);
      response.writeHead(302, { location: `${webBaseUrl()}/usuarios.html?gmail=error` });
      return response.end();
    }
  }
  if (!url.pathname.startsWith('/email/gmail')) return false;
  if (!fullAdmin(user)) return json(response, 403, { error: 'admin_required' }, request);
  if (request.method === 'GET' && url.pathname === '/email/gmail/status') {
    const item = (await pool.query('SELECT sender_email, connected_at FROM company_email_integrations WHERE company_id=$1 AND provider=$2', [user.companyId, 'gmail'])).rows[0];
    return json(response, 200, { connected: Boolean(item), senderEmail: item?.sender_email || null, connectedAt: item?.connected_at || null }, request);
  }
  if (request.method === 'POST' && url.pathname === '/email/gmail/connect') {
    try {
      const oauth = client();
      const state = signToken({ gmailConnect: true, companyId: user.companyId, userId: user.userId });
      return json(response, 200, { authorizationUrl: oauth.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope, state }) }, request);
    } catch (error) { return json(response, 503, { error: error.message }, request); }
  }
  return false;
}

module.exports = { handleGmailEmail, sendGmailEmail, sendVerificationEmail, sendRobotEvidenceEmail, sendUelCancellationEmail };
