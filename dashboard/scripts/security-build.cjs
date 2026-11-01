/* Build-time prerendering has no production credentials. Runtime validation stays strict. */
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const env = { ...process.env };
const generated = [];
for (const name of ['NEXTAUTH_SECRET','DASHBOARD_API_KEY','INTERNAL_ACTOR_SECRET','OAUTH_TOKEN_SECRET','CUSTOM_BOT_ENCRYPTION_KEY','LOUCKUP_SECRET_KEY','BACKUP_SIGNING_KEY','MAINTENANCE_CONFIRM_SECRET','VERIFICATION_OAUTH_SECRET']) {
  if (!env[name]) { env[name] = randomBytes(48).toString('base64url'); generated.push(env[name]); }
}
// Never bypass runtime checks, persist these keys, or expose them through NEXT_PUBLIC_*.
const result = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build', '--webpack'], { env, stdio: 'inherit' });
if (result.status === 0) {
  const fs = require('node:fs'); const path = require('node:path');
  function scan(folder) { for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (/\.(js|json|map)$/.test(file)) {
      const contents = fs.readFileSync(file, 'utf8');
      if ([...generated, ...(env.WARTUNG_PASSWORT ? [env.WARTUNG_PASSWORT] : [])].some(key => contents.includes(key))) {
        console.error('Build refused: a generated private key reached a browser asset'); process.exit(1);
      }
    }
  } }
  scan(path.join(process.cwd(), '.next/static'));
}
process.exit(result.status ?? 1);
