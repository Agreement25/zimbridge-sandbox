// REDEPLOY TRIGGER - no logic change
// FIXED V3.1 - findUser now lists + searches, Supabase has no ?email= filter
const SUPABASE_URL = "https://xrpingjobhixpkrersgq.supabase.co";
const EMAILJS_SERVICE = "service_uzg4zyo";
const EMAILJS_TEMPLATE = "template_xoe2ztx";
const EMAILJS_PUBLIC = "LY_dPXxLAvl10y7Oo";

exports.handler = async (event) => {
  const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'method' }) };
  try {
    const { action, email, code, newPassword } = JSON.parse(event.body || '{}');
    const em = (email || '').trim().toLowerCase();
    if (!em || !em.includes('@')) return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'email' }) };
    const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const EMAILJS_PRIVATE = process.env.EMAILJS_PRIVATE_KEY;
    if (!SERVICE_KEY) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'server-config' }) };
    const supa = (path, opts = {}) => fetch(SUPABASE_URL + path, { ...opts, headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opts.headers || {}) } });

    async function findUser() {
      for (let page = 1; page <= 5; page++) {
        const r = await supa('/auth/v1/admin/users?per_page=100&page=' + page, { method: 'GET' });
        const j = await r.json().catch(() => null);
        const users = (j && j.users) || [];
        if (!users.length) break;
        const found = users.find(u => (u.email || '').toLowerCase() === em);
        if (found) return found;
        if (users.length < 100) break;
      }
      return null;
    }

    if (action === 'request-code') {
      const user = await findUser();
      if (!user) return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
      const newCode = Math.floor(100000 + Math.random() * 900000).toString();
      const expires = Date.now() + 10 * 60 * 1000;
      await supa('/rest/v1/zb_reset_codes', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ email: em, code: newCode, expires_at: expires, attempts: 0, locked_until: 0, created_at: Date.now() }) });
      try {
        const er = await fetch('https://api.emailjs.com/api/v1.0/email/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ service_id: EMAILJS_SERVICE, template_id: EMAILJS_TEMPLATE, user_id: EMAILJS_PUBLIC, accessToken: EMAILJS_PRIVATE, template_params: { code: newCode, to_email: em, email: em } }) });
        console.log('EMAILJS status', er.status);
      } catch (e) { console.log('EMAILJS error', e); }
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    }
    if (action === 'verify-reset') {
      if (!code || !newPassword || newPassword.length < 6) return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'input' }) };
      const r = await supa('/rest/v1/zb_reset_codes?email=eq.' + encodeURIComponent(em) + '&select=*', { method: 'GET' });
      const rows = await r.json().catch(() => []);
      const row = rows && rows[0];
      if (!row) return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'wrong-code', attempts: 0 }) };
      if (row.locked_until && Date.now() < row.locked_until) return { statusCode: 429, headers, body: JSON.stringify({ ok: false, error: 'locked' }) };
      if (Date.now() > row.expires_at) return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'expired' }) };
      if (String(row.code) !== String(code).trim()) {
        const att = (row.attempts || 0) + 1;
        const locked = att >= 10 ? Date.now() + 15 * 60 * 1000 : 0;
        await supa('/rest/v1/zb_reset_codes?email=eq.' + encodeURIComponent(em), { method: 'PATCH', body: JSON.stringify({ attempts: att, locked_until: locked }) });
        return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: att >= 10 ? 'locked' : 'wrong-code', attempts: att }) };
      }
      const user = await findUser();
      if (!user) return { statusCode: 404, headers, body: JSON.stringify({ ok: false, error: 'not-found' }) };
      const upd = await supa('/auth/v1/admin/users/' + user.id, { method: 'PUT', body: JSON.stringify({ password: newPassword, email_confirm: true }) });
      if (!upd.ok) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'update-failed' }) };
      await supa('/rest/v1/zb_reset_codes?email=eq.' + encodeURIComponent(em), { method: 'DELETE' });
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    }
    return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'action' }) };
  } catch (e) { return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'server' }) }; }
};
