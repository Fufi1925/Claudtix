/* Synthetic per-test-process configuration; never reads a deployment .env. */
const crypto = require('node:crypto');
for (const name of ['NEXTAUTH_SECRET','INTERNAL_ACTOR_SECRET','OAUTH_TOKEN_SECRET','CUSTOM_BOT_ENCRYPTION_KEY','LOUCKUP_SECRET_KEY','BACKUP_SIGNING_KEY','MAINTENANCE_CONFIRM_SECRET','VERIFICATION_OAUTH_SECRET']) {
  process.env[name] ||= crypto.randomBytes(48).toString('base64url');
}
// The framework's server-only marker deliberately throws outside React's server
// conditions; this fixture runs the real server helper in Node, never in a browser.
const Module = require('node:module');
const original = Module._load;
Module._load = function(name, ...args) { if (name === 'server-only') return {}; return original.call(this, name, ...args); };
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');
const resolve = Module._resolveFilename;
const root = path.resolve(__dirname, '..');
Module._resolveFilename = function(name, ...args) { return resolve.call(this, name.startsWith('@/') ? path.join(root, name.slice(2)) : name, ...args); };
for (const extension of ['.ts','.tsx']) Module._extensions[extension] = (mod,file) => mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'), {
  compilerOptions: { module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true },
}).outputText, file);

// Node-only render tests do not evaluate presentation. Browser checks load the
// real CSS; this maps CSS-module class names while preserving component logic.
Module._extensions['.css'] = mod => { mod.exports = new Proxy({}, { get: (_, key) => String(key) }); };
