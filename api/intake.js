// Press pass and volunteer applications.
// 1. Emails the application to info@ through Brevo (from info@, reply-to the applicant).
// 2. Sends the applicant a fixed confirmation from info@, with info@ in BCC.
// 3. Adds the applicant to the Volunteer or Press list in Brevo (never the Newsletter list).
// Answers 200 only when the email to info@ was accepted, so the page can fall back if not.
// Env (Vercel): BREVO_API_KEY; optional BREVO_PRESS_LIST_ID, BREVO_VOLUNTEER_LIST_ID.
import { clean, mailInfo, mailApplicant, addContact, validEmail } from './_brevo.js';

const KINDS = {
  volunteer: {
    listEnv: 'BREVO_VOLUNTEER_LIST_ID', listId: 12,
    subject: 'New volunteer application',
    confirmSubject: 'Your volunteer application, The Sovereign Summit',
    confirm: [
      'Hello,',
      'Thank you for applying to volunteer at The Sovereign Summit, February 4 to 7, 2027, at the Fontainebleau Miami Beach.',
      'We have received your application. We will review it and follow up by email.',
      'If you have a question in the meantime, reply to this email.'
    ],
    fields: [
      ['phone', 'Phone', 'VOL_PHONE'], ['city', 'City', 'VOL_CITY'], ['days', 'Days', 'VOL_DAYS'],
      ['areas', 'Where they would like to help', 'VOL_AREAS'], ['profile', 'LinkedIn or X', 'VOL_PROFILE'],
      ['experience', 'Relevant experience', 'VOL_EXPERIENCE'], ['notes', 'Anything else', 'VOL_NOTES']
    ]
  },
  press: {
    listEnv: 'BREVO_PRESS_LIST_ID', listId: 13,
    subject: 'New press pass application',
    confirmSubject: 'Your press pass application, The Sovereign Summit',
    confirm: [
      'Hello,',
      'Thank you for applying for a press pass to The Sovereign Summit, February 4 to 7, 2027, at the Fontainebleau Miami Beach.',
      'We have received your application. Press credentials are reviewed individually, and we will follow up by email.',
      'For questions or interview requests in the meantime, reply to this email.'
    ],
    fields: [
      ['outlet', 'Outlet / publication', 'OUTLET'], ['role', 'Role', 'PRESS_ROLE'], ['website', 'Website or channel', 'WEBSITE'],
      ['x_handle', 'X handle', 'X_HANDLE'], ['coverage_plans', 'Plans to cover', 'COVERAGE_PLANS'],
      ['recent_work', 'Recent pieces', 'RECENT_WORK']
    ]
  }
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const body = req.body || {};
  const kind = KINDS[body.kind];
  if (!kind) return res.status(422).json({ error: 'Unknown form' });
  if (clean(body._honey)) return res.status(200).json({ ok: true });

  const email = clean(body.email, 200).toLowerCase();
  if (!validEmail(email)) return res.status(422).json({ error: 'Invalid email' });
  const fullName = clean(body.name, 200);

  const key = process.env.BREVO_API_KEY;
  if (!key) return res.status(503).json({ error: 'Not configured' });

  const rows = [['Name', fullName], ['Email', email]].concat(kind.fields.map(function (f) { return [f[1], clean(body[f[0]])]; }));
  const sent = await mailInfo(
    key,
    kind.subject + ' - ' + (fullName || email).replace(/[\r\n]+/g, ' ').slice(0, 120),
    'Submitted on thesovereignsummit.com/' + body.kind + '. Reply to this email to answer the applicant.',
    rows,
    { email: email, name: fullName || email }
  );
  if (!sent) return res.status(502).json({ error: 'Email not sent' });

  // Confirmation to the applicant, info@ in BCC: best effort.
  await mailApplicant(key, email, kind.confirmSubject, kind.confirm);

  // List copy: best effort, never blocks the answer.
  const listId = parseInt(process.env[kind.listEnv] || '', 10) || kind.listId;
  const parts = fullName.split(/\s+/);
  const base = { FIRSTNAME: parts.shift() || '', LASTNAME: parts.join(' ') };
  const extra = { SOURCE: 'thesovereignsummit.com/' + body.kind };
  kind.fields.forEach(function (f) { const v = clean(body[f[0]], 1000); if (v) extra[f[2]] = v; });
  try {
    let r = await addContact(key, { email: email, listIds: [listId], updateEnabled: true, attributes: Object.assign({}, base, extra) });
    // A custom attribute missing in Brevo: still add the contact with name only.
    if (r.status === 400) await addContact(key, { email: email, listIds: [listId], updateEnabled: true, attributes: base });
  } catch (err) {}

  return res.status(200).json({ ok: true });
}
