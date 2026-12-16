// ═══════════ ODDLY, INC. — OUTBOX ═══════════
// A tiny SMTP client for Zoho Mail, with no dependencies, so the site still
// needs no package.json or build step. Files in /api that start with "_" are
// not exposed as endpoints by Vercel.
//
// Vercel environment variables (Project → Settings → Environment Variables):
//   ZOHO_USER          the Zoho address that sends, e.g. sstubborn@oddly-inc.com
//   ZOHO_APP_PASSWORD  an app-specific password made in Zoho (never the real password)
//   ZOHO_SMTP_HOST     optional, default smtp.zoho.com (smtp.zoho.eu, .in, … for other regions)
//   STEPHEN_INBOX      optional, where new ideas with an email address are copied
//                      (defaults to ZOHO_USER)
const tls = require('tls');

const env = k => (process.env[k] || '').trim();
const mailConfigured = () => !!(env('ZOHO_USER') && env('ZOHO_APP_PASSWORD'));

// One line: no CR/LF, so a value can never add a header of its own.
const oneLine = (s, max = 200) => String(s == null ? '' : s).replace(/[\r\n\t\0]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const EMAIL_RE = /^[^\s@<>()",;:\\\[\]]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const isEmail = s => typeof s === 'string' && s.length <= 254 && EMAIL_RE.test(s);

const b64 = s => Buffer.from(String(s), 'utf8').toString('base64');
const wrap76 = s => s.replace(/.{1,76}/g, '$&\r\n');
const encWord = s => /^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + b64(s) + '?=';
const addr = (name, email) => (name ? `"${encWord(oneLine(name).replace(/"/g, "'"))}" ` : '') + `<${email}>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function buildMessage({ fromName, from, to, replyTo, subject, text, html }) {
  const boundary = 'oddly-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  const domain = from.split('@')[1] || 'oddly-inc.com';
  const head = [
    `From: ${addr(fromName, from)}`,
    `To: <${to}>`,
    replyTo ? `Reply-To: <${replyTo}>` : null,
    `Subject: ${encWord(oneLine(subject, 180))}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${Date.now()}.${Math.random().toString(36).slice(2)}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ].filter(Boolean);
  const part = (type, body) => [
    `--${boundary}`,
    `Content-Type: ${type}; charset=UTF-8`,
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(body)),
  ].join('\r\n');
  return head.join('\r\n') + '\r\n\r\n' + part('text/plain', text) + '\r\n' + part('text/html', html) + `\r\n--${boundary}--\r\n`;
}

// Talks SMTP over implicit TLS (port 465), which is what Zoho documents.
function smtpSend({ host, port, user, pass, from, to, data, timeoutMs = 15000 }) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port, servername: host });
    let buf = '', waiting = null, done = false;
    const finish = err => { if (done) return; done = true; clearTimeout(timer); sock.destroy(); err ? reject(err) : resolve(); };
    const timer = setTimeout(() => finish(new Error('SMTP timeout')), timeoutMs);
    sock.setEncoding('utf8');
    sock.on('error', finish);
    sock.on('close', () => finish(new Error('SMTP connection closed')));
    sock.on('data', chunk => {
      buf += chunk;
      // A reply is complete once a line reads "NNN text" (not "NNN-text").
      const lines = buf.split('\r\n');
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) {
          const reply = lines.slice(0, i + 1).join('\n');
          buf = lines.slice(i + 1).join('\r\n');
          if (waiting) { const w = waiting; waiting = null; w(reply); }
          return;
        }
      }
    });
    const next = () => new Promise(r => { waiting = r; });
    const expect = async (codes, step) => {
      const reply = await next();
      const code = +reply.slice(0, 3);
      if (!codes.includes(code)) throw new Error(`SMTP ${step} failed (${code})`);
      return reply;
    };
    const cmd = (line, codes, step) => { const p = expect(codes, step); sock.write(line + '\r\n'); return p; };

    (async () => {
      await expect([220], 'greeting');
      await cmd('EHLO oddly-inc.com', [250], 'EHLO');
      await cmd('AUTH LOGIN', [334], 'AUTH');
      await cmd(b64(user), [334], 'AUTH user');
      await cmd(b64(pass), [235], 'AUTH password');
      await cmd(`MAIL FROM:<${from}>`, [250], 'MAIL FROM');
      await cmd(`RCPT TO:<${to}>`, [250, 251], 'RCPT TO');
      await cmd('DATA', [354], 'DATA');
      const body = data.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
      await cmd(body + (body.endsWith('\r\n') ? '' : '\r\n') + '.', [250], 'message');
      sock.write('QUIT\r\n');
      finish();
    })().catch(finish);
  });
}

async function sendMail({ fromName = 'Stephen Stubborn', to, replyTo, subject, text, html }) {
  if (!mailConfigured()) { const e = new Error('Mail is not configured'); e.code = 'NOT_CONFIGURED'; throw e; }
  if (!isEmail(to)) throw new Error('Bad recipient');
  const from = env('ZOHO_USER');
  const data = buildMessage({ fromName, from, to, replyTo: isEmail(replyTo) ? replyTo : '', subject, text, html });
  await smtpSend({
    host: env('ZOHO_SMTP_HOST') || 'smtp.zoho.com',
    port: +env('ZOHO_SMTP_PORT') || 465,
    user: from, pass: env('ZOHO_APP_PASSWORD'),
    from, to, data,
  });
}

// Reads a JSON body whether or not Vercel already parsed it.
async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 20000) break; }
  try { return JSON.parse(raw || '{}'); } catch { return {}; }
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

module.exports = { env, mailConfigured, oneLine, isEmail, esc, sendMail, readJson, send };
