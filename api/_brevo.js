// Shared Brevo helpers for the site's functions. Files starting with _ are not routes.
const INFO = 'info@thesovereignsummit.com';
const SENDER = { name: 'The Sovereign Summit', email: INFO };

export function clean(v, max) {
  if (Array.isArray(v)) v = v.join(', ');
  return (v == null ? '' : String(v)).replace(/\r/g, '').trim().slice(0, max || 2000);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

async function brevo(key, path, payload, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, ms || 10000);
  try {
    return await fetch('https://api.brevo.com/v3' + path, {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
  } finally {
    clearTimeout(t);
  }
}

// One email to info@, from info@. rows: [[label, value], ...]. Returns true when Brevo accepted it.
export async function mailInfo(key, subject, intro, rows, replyTo) {
  const shown = rows.filter(function (r) { return r[1]; });
  const html =
    '<p style="font-family:Arial,sans-serif;font-size:14px;color:#222">' + esc(intro) + '</p>' +
    '<table cellpadding="6" cellspacing="0" style="font-family:Arial,sans-serif;font-size:14px;color:#222;border-collapse:collapse">' +
    shown.map(function (r) {
      return '<tr><td style="vertical-align:top;font-weight:bold;border-bottom:1px solid #ddd;white-space:nowrap">' + esc(r[0]) +
        '</td><td style="border-bottom:1px solid #ddd;white-space:pre-wrap">' + esc(r[1]) + '</td></tr>';
    }).join('') + '</table>';
  const text = intro + '\n\n' + shown.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n');
  const payload = { sender: SENDER, to: [{ email: INFO, name: 'The Sovereign Summit' }], subject: subject, htmlContent: html, textContent: text };
  if (replyTo && replyTo.email) payload.replyTo = replyTo;
  try {
    const r = await brevo(key, '/smtp/email', payload, 10000);
    return r.ok;
  } catch (err) {
    return false;
  }
}

export async function addContact(key, payload) {
  return brevo(key, '/contacts', payload, 8000);
}

export function validEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

// Fixed confirmation to the applicant, from info@ (no BCC; info@ gets the full answers separately).
// It never echoes what the applicant typed, so the form can't be used to send other text to anyone.
export async function mailApplicant(key, to, subject, paragraphs) {
  const sign = ['The Sovereign Summit', 'thesovereignsummit.com'];
  const html = paragraphs.map(function (p) {
    return '<p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#222;margin:0 0 14px">' + esc(p) + '</p>';
  }).join('') + '<p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#222;margin:0">' + sign.map(esc).join('<br>') + '</p>';
  const text = paragraphs.join('\n\n') + '\n\n' + sign.join('\n');
  try {
    const r = await brevo(key, '/smtp/email', {
      sender: SENDER, to: [{ email: to }], replyTo: SENDER,
      subject: subject, htmlContent: html, textContent: text
    }, 10000);
    return r.ok;
  } catch (err) {
    return false;
  }
}
