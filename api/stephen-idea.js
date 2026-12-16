// POST /api/stephen-idea
// Called by the "Message Stephen Stubborn, Literally" form when someone leaves
// an email address. It copies the idea and the address to Stephen's Zoho
// inbox (Reply-To is the person), so whoever answers as Stephen knows who to
// email when the idea goes live, and a reply reaches them. Nothing is sent to the
// person here, so the form cannot be used to email strangers.
const { env, mailConfigured, oneLine, isEmail, esc, sendMail, readJson, send } = require('./_mail');

// Copied to Stephen's own inbox when someone leaves an address, so there is
// a list of people to tell. Reply-To is the person, so a reply reaches them.
function inboxEmail({ name, email, product, improves, idea, ref }) {
  const lines = [
    `New idea for the Office of the Chief Executive${ref ? ' — ' + oneLine(ref, 40) : ''}.`,
    `They want an email when it is live.`,
    '',
    `Name: ${oneLine(name, 80) || '(none)'}`,
    `Email: ${email}`,
    `Product: ${oneLine(product, 80)}`,
    `Improves: ${oneLine(improves, 120)}`,
    '',
    String(idea || '').slice(0, 2000),
    '',
    'When it is live, reply to this email as Stephen. Replies go to them.',
  ];
  const text = lines.join('\n');
  return {
    subject: `New idea: ${oneLine(product, 80)}${ref ? ' (' + oneLine(ref, 40) + ')' : ''}`,
    text,
    html: `<!DOCTYPE html><html><body><pre style="font-family:Menlo,monospace;font-size:13px;white-space:pre-wrap">${esc(text)}</pre></body></html>`,
  };
}


module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { ok: false, error: 'method' }); }
  if (!mailConfigured()) return send(res, 503, { ok: false, error: 'not_configured' });

  const b = await readJson(req);
  if (b.website) return send(res, 200, { ok: true });                      // honeypot: a bot, not a person
  const email = oneLine(b.email, 254);
  const v = {
    name: oneLine(b.name, 80), email, product: oneLine(b.product, 80),
    improves: oneLine(b.improves, 120), idea: String(b.idea || '').slice(0, 2000).trim(),
    ref: /^ODL-\d{5}$/.test(b.ref || '') ? b.ref : '',
  };
  if (!isEmail(email)) return send(res, 400, { ok: false, error: 'email' });
  if (!v.product || !v.improves || !v.idea) return send(res, 400, { ok: false, error: 'missing' });

  const inbox = isEmail(env('STEPHEN_INBOX')) ? env('STEPHEN_INBOX') : env('ZOHO_USER');
  try {
    await sendMail({ fromName: 'Message Stephen Stubborn', to: inbox, replyTo: email, ...inboxEmail(v) });
    return send(res, 200, { ok: true });
  } catch (err) {
    console.error('stephen-idea send failed:', err.message);
    return send(res, 502, { ok: false, error: 'send' });
  }
};
