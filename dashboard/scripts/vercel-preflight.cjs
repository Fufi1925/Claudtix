// This check runs only on Vercel. Existing Railway/local builds stay unchanged.
const { URL } = require('node:url');

function validate(env) {
  if (env.VERCEL !== '1') return;
  if (env.VERCEL_GIT_COMMIT_REF !== 'kostenlos') throw new Error('Only the kostenlos branch may deploy this Vercel project.');
  if (env.CLOUDTIX_VERCEL_ACTIVATED !== '1') throw new Error('Vercel hosting is not activated. Complete the migration checks before setting CLOUDTIX_VERCEL_ACTIVATED=1.');
  for (const name of ['NEXTAUTH_URL', 'API_BASE_URL']) {
    let url;
    try { url = new URL(env[name]); } catch { throw new Error(`${name} is missing or invalid.`); }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.hostname.endsWith('.internal') ||
        (name === 'NEXTAUTH_URL' ? url.pathname !== '/' : url.pathname.replace(/\/$/, '') !== '/api/v1')) {
      throw new Error(`${name} must be an explicit public HTTPS URL (${name === 'NEXTAUTH_URL' ? 'origin only' : '/api/v1'}).`);
    }
  }
  for (const name of ['DASHBOARD_API_KEY', 'NEXTAUTH_SECRET']) {
    if (!env[name] || env[name].length < 32) throw new Error(`${name} must be a stable server-only secret, at least 32 characters.`);
  }
  if (!(env.UNIVERSITY_DISCORD_CLIENT_ID || env.MAIN_BOT_CLIENT_ID || env.DISCORD_CLIENT_ID) ||
      !(env.UNIVERSITY_DISCORD_CLIENT_SECRET || env.MAIN_BOT_CLIENT_SECRET || env.DISCORD_CLIENT_SECRET)) {
    throw new Error('Discord OAuth client credentials are missing.');
  }
  for (const name of Object.keys(env)) {
    if (name.startsWith('NEXT_PUBLIC_') && /TOKEN|SECRET|PASSWORD|API_KEY|DATABASE_URL|CA_CERT/.test(name)) {
      throw new Error('A secret was configured with NEXT_PUBLIC_. Remove it before building.');
    }
  }
}
module.exports = { validate };
if (require.main === module) validate(process.env);
