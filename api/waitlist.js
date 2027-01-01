module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed.' }); }
  const origin = req.headers.origin, host = req.headers.host;
  if (origin && host && new URL(origin).host !== host) return res.status(403).json({ error: 'Request origin not allowed.' });
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (body.website) return res.status(200).json({ ok: true });
  const clean = (v, n) => typeof v === 'string' ? v.trim().replace(/[<>]/g, '').slice(0, n) : '';
  const name = clean(body.name, 100);
  const email = clean(body.email, 254).toLowerCase();
  const companyWebsite = clean(body.companyWebsite, 250);
  let parsedWebsite;
  try { parsedWebsite = new URL(companyWebsite); } catch (_) {}
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !parsedWebsite || !['http:', 'https:'].includes(parsedWebsite.protocol) || body.consent !== true) {
    return res.status(400).json({ error: 'Enter your name, a valid work email, a valid company website, and provide permission.' });
  }
  const { AIRTABLE_TOKEN, AIRTABLE_WAITLIST_BASE_ID, AIRTABLE_WAITLIST_TABLE_ID } = process.env;
  if (!AIRTABLE_TOKEN || !AIRTABLE_WAITLIST_BASE_ID || !AIRTABLE_WAITLIST_TABLE_ID) return res.status(503).json({ error: 'The waitlist is not connected yet.' });
  const endpoint = `https://api.airtable.com/v0/${encodeURIComponent(AIRTABLE_WAITLIST_BASE_ID)}/${encodeURIComponent(AIRTABLE_WAITLIST_TABLE_ID)}`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${AIRTABLE_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: [{ fields: {
        Name: name,
        Email: email,
        'Company website': parsedWebsite.toString(),
        Status: 'Test requested',
        Joined: new Date().toISOString(),
        Consent: true,
        Source: 'Aether AI response-time test'
      }}] })
    });
    if (!response.ok) {
      console.error('Airtable waitlist write failed:', response.status, (await response.text()).slice(0, 500));
      return res.status(502).json({ error: 'We could not save your details right now. Please try again.' });
    }
    return res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Waitlist storage request failed.');
    return res.status(502).json({ error: 'We could not save your details right now. Please try again.' });
  }
};
