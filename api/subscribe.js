// Newsletter signup: adds the address to the Newsletter list, then emails info@ about it.
// The info@ email is best effort and never fails the signup.
import { clean, mailInfo, addContact, validEmail } from './_brevo.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const body = req.body || {};
  const email = clean(body.email, 200).toLowerCase();
  if (!validEmail(email)) {
    return res.status(422).json({ error: 'Invalid email' });
  }
  const key = process.env.BREVO_API_KEY;
  const listId = parseInt(process.env.BREVO_LIST_ID || '', 10);
  if (!key || !listId) {
    return res.status(500).json({ error: 'Not configured' });
  }
  let r;
  try {
    r = await addContact(key, {
      email: email,
      listIds: [listId],
      updateEnabled: true,
      attributes: { SOURCE: 'thesovereignsummit.com' }
    });
  } catch (err) {
    return res.status(502).json({ error: 'Upstream error' });
  }
  // 201 = created, 204 = existing contact updated/added to list
  if (!r.ok) {
    return res.status(502).json({ error: 'Upstream error' });
  }
  const page = clean(body.page, 200).replace(/[^\w\/.\-]/g, '') || '/';
  await mailInfo(
    key,
    'New newsletter signup - ' + email,
    'Someone subscribed to the newsletter on thesovereignsummit.com.',
    [['Email', email], ['Page', 'thesovereignsummit.com' + page], ['Status', r.status === 201 ? 'New contact' : 'Already in Brevo, added to the list']],
    { email: email }
  );
  return res.status(200).json({ ok: true });
}
