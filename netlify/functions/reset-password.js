// ZimBridge V21 - Customer password reset via ZimBridge code
// PUBLIC values are in this file on purpose - they are safe, same as in index.html
// ONLY secret is SUPABASE_SERVICE_ROLE_KEY, from Netlify Env Vars ONLY, never in file
// Required Netlify Env Var: SUPABASE_SERVICE_ROLE_KEY only

exports.handler = async (event) => {
  const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST,OPTIONS' };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '{}' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok:false, error:'method' }) };
  const SUPABASE_URL = "https://xrpingjobhixpkrersgq.supabase.co";
  const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const EMAILJS_SERVICE = "service_uzg4zyo";
  const EMAILJS_TEMPLATE = "template_xoe2ztx";
  const EMAILJS_PUBLIC_KEY = "LY_dPXxLAvl10y7Oo";
  if (!SERVICE_KEY) return { statusCode: 500, headers, body: JSON.stringify({ ok:false, error:'not-configured' }) };
  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch(e) {}
  const email = (body.email || '').toLowerCase().trim();
  const action = body.action;
  if (!email || !email.includes('@')) return { statusCode: 400, headers, body: JSON.stringify({ ok:false, error:'bad-email' }) };
  const sb = async (path, method, payload) => {
    const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, { method, headers: { 'apikey': SERVICE_KEY, 'Authorization': 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json', 'Prefer': 'return=representation' }, body: payload ? JSON.stringify(payload) : undefined });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch(e) {}
    return { status: r.status, json: j, text: t };
  };
  const findUser = async () => {
    const r = await fetch(SUPABASE_URL + '/auth/v1/admin/users?per_page=1000', { headers: { 'apikey': SERVICE_KEY, 'Authorization': 'Bearer ' + SERVICE_KEY } });
    if (!r.ok) return null;
    const users = await r.json();
    const list = users.users || users;
    return (Array.isArray(list) ? list : []).find(u => (u.email||'').toLowerCase() === email) || null;
  };
  if (action === 'request-code') {
    const user = await findUser();
    if (!user) return { statusCode: 200, headers, body: JSON.stringify({ ok:false, error:'not-found' }) };
    const code = Math.floor(100000 + Math.random()*900000).toString();
    const expires = Date.now() + 10*60*1000;
    await sb('zb_reset_codes?email=eq.' + encodeURIComponent(email), 'DELETE');
    await sb('zb_reset_codes', 'POST', { email, code, attempts: 0, expires_at: expires, locked_until: 0 });
    try {
      await fetch('https://api.emailjs.com/api/v1.0/email/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ service_id: EMAILJS_SERVICE, template_id: EMAILJS_TEMPLATE, user_id: EMAILJS_PUBLIC_KEY, template_params: { code, to_email: email, from_name: 'ZimBridge', subject: 'ZimBridge - Your verification code' } }) });
    } catch(e) {}
    return { statusCode: 200, headers, body: JSON.stringify({ ok:true }) };
  }
  if (action === 'verify-reset') {
    const code = (body.code||'').trim();
    const newPassword = body.newPassword || '';
    if (!code || !newPassword || newPassword.length < 6) return { statusCode: 400, headers, body: JSON.stringify({ ok:false, error:'bad-input' }) };
    const got = await sb('zb_reset_codes?email=eq.' + encodeURIComponent(email) + '&select=*', 'GET');
    const row = Array.isArray(got.json) ? got.json[0] : null;
    if (!row) return { statusCode: 400, headers, body: JSON.stringify({ ok:false, error:'expired' }) };
    if (row.locked_until && Date.now() < row.locked_until) return { statusCode: 429, headers, body: JSON.stringify({ ok:false, error:'locked' }) };
    if (Date.now() > row.expires_at) return { statusCode: 400, headers, body: JSON.stringify({ ok:false, error:'expired' }) };
    if (String(row.code) !== String(code)) {
      const attempts = (row.attempts||0) + 1;
      const locked = attempts >= 10 ? Date.now() + 15*60*1000 : 0;
      await sb('zb_reset_codes?email=eq.' + encodeURIComponent(email), 'PATCH', { attempts, locked_until: locked });
      return { statusCode: 400, headers, body: JSON.stringify({ ok:false, error:'wrong-code', attempts }) };
    }
    const user = await findUser();
    if (!user) return { statusCode: 404, headers, body: JSON.stringify({ ok:false, error:'not-found' }) };
    const upd = await fetch(SUPABASE_URL + '/auth/v1/admin/users/' + user.id, { method: 'PUT', headers: { 'apikey': SERVICE_KEY, 'Authorization': 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: newPassword }) });
    if (!upd.ok) return { statusCode: 500, headers, body: JSON.stringify({ ok:false, error:'update-failed' }) };
    await sb('zb_reset_codes?email=eq.' + encodeURIComponent(email), 'DELETE');
    return { statusCode: 200, headers, body: JSON.stringify({ ok:true }) };
  }
  return { statusCode: 400, headers, body: JSON.stringify({ ok:false, error:'bad-action' }) };
};
