// V18 SANDBOX status - checks Netlify Env Vars
exports.handler = async () => {
  const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' };
  const momoOk = !!(process.env.MOMO_COLL_SUB_KEY && process.env.MOMO_COLL_USER && process.env.MOMO_COLL_KEY);
  const momoDisbOk = !!(process.env.MOMO_DISB_SUB_KEY && process.env.MOMO_DISB_USER && process.env.MOMO_DISB_KEY);
  const ecoOk = !!(process.env.ECOCASH_USERNAME && process.env.ECOCASH_PASSWORD && process.env.ECOCASH_MERCHANT_CODE);
  const auto = momoOk && ecoOk;
  return { statusCode: 200, headers, body: JSON.stringify({ momoOk, momoDisbOk, ecoOk, auto, backendOk: true, env: 'sandbox' }) };
};
