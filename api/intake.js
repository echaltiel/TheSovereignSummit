// Press pass and volunteer applications: adds the applicant to a Brevo list.
// The form still posts to email as before; this is a parallel copy for Brevo.
// Env (Vercel): BREVO_API_KEY (already used by /api/subscribe),
// BREVO_PRESS_LIST_ID, BREVO_VOLUNTEER_LIST_ID.
const KINDS = {
  press: {
    listEnv: 'BREVO_PRESS_LIST_ID',
    fields: {
      outlet: 'OUTLET', role: 'PRESS_ROLE', website: 'WEBSITE', x_handle: 'X_HANDLE',
      coverage_plans: 'COVERAGE_PLANS', recent_work: 'RECENT_WORK'
    }
  },
  volunteer: {
    listEnv: 'BREVO_VOLUNTEER_LIST_ID',
    fields: {
      phone: 'VOL_PHONE', city: 'VOL_CITY', days: 'VOL_DAYS', areas: 'VOL_AREAS',
      profile: 'VOL_PROFILE', experience: 'VOL_EXPERIENCE', notes: 'VOL_NOTES'
    }
  }
};

function clean(v) {
  if (Array.isArray(v)) v = v.join(', ');
  return (v == null ? '' : String(v)).trim().slice(0, 1000);
}

async function addContact(key, payload) {
  return fetch('https://api.brevo.com/v3/contacts', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload)
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const body = req.body || {};
  const kind = KINDS[body.kind];
  if (!kind) return res.status(422).json({ error: 'Unknown form' });
  if (clean(body._honey)) return res.status(200).json({ ok: true });

  const email = clean(body.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(422).json({ error: 'Invalid email' });

  const key = process.env.BREVO_API_KEY;
  const listId = parseInt(process.env[kind.listEnv] || '', 10);
  if (!key || !listId) return res.status(503).json({ error: 'Not configured' });

  const name = clean(body.name).split(/\s+/);
  const base = { FIRSTNAME: name.shift() || '', LASTNAME: name.join(' ') };
  const extra = { SOURCE: 'thesovereignsummit.com/' + body.kind };
  Object.keys(kind.fields).forEach(function (f) {
    const v = clean(body[f]);
    if (v) extra[kind.fields[f]] = v;
  });

  let r = await addContact(key, { email: email, listIds: [listId], updateEnabled: true, attributes: Object.assign({}, base, extra) });
  // If a custom attribute is missing in Brevo, still add the contact to the list with name only.
  if (r.status === 400) {
    r = await addContact(key, { email: email, listIds: [listId], updateEnabled: true, attributes: base });
  }
  if (r.ok) return res.status(200).json({ ok: true });
  return res.status(502).json({ error: 'Upstream error' });
}
