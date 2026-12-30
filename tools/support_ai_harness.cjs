/** Echte Dashboard-Seiten mit erfundenen Daten in einem lokalen Browser. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../dashboard');
const BRAND = JSON.parse(fs.readFileSync(root + '/lib/brand-asset-manifest.json', 'utf8'));
function tooling(name) {
  const places = [root, process.env.CLOUDTIX_BROWSER_TOOLS].filter(Boolean);
  try { return require(name); } catch { return require(require.resolve(name, { paths: places })); }
}
const TYPES = { '.js': 'application/javascript', '.css': 'text/css', '.gif': 'image/gif', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.json': 'application/json' };

async function start({ api = {} } = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudtix-support-ai-'));
  const runtime = root + '/tests/fixtures/monochrome-audit-runtime.tsx';
  fs.writeFileSync(out + '/input.css', '@tailwind base;@tailwind components;@tailwind utilities;');
  execFileSync(process.execPath, [root + '/node_modules/tailwindcss/lib/cli.js', '-c', root + '/tailwind.config.ts', '-i', out + '/input.css', '-o', out + '/tailwind.css', '--content',
    root + '/components/**/*.tsx,' + root + '/app/dashboard/**/*.tsx,' + root + '/tests/fixtures/monochrome-audit.tsx'], { stdio: 'pipe', cwd: root });
  await tooling('esbuild').build({
    entryPoints: [root + '/tests/fixtures/monochrome-audit.tsx'], bundle: true, external: ['/fonts/*', '/images/*', '/emojis/*'], outfile: out + '/app.js', jsx: 'automatic', logLevel: 'error', logLimit: 5, loader: { '.png': 'dataurl', '.webp': 'dataurl' },
    nodePaths: [root + '/node_modules'], alias: { '@': root }, define: { 'process.env': '{}', 'process.env.NODE_ENV': '"development"' },
    plugins: [{ name: 'services', setup(build) {
      build.onResolve({ filter: /^(next\/link|next\/navigation|next-auth\/react|@\/lib\/api|@\/components\/(?:cloudy\/cloudy-dashboard-motion|dashboard\/(?:role-impact-review|discord-id-inspector)|ui\/details-motion|coins\/coin-panel|theme-toggle|global-search))$/ }, () => ({ path: runtime }));
      build.onResolve({ filter: /^next\/dynamic$/ }, () => ({ path: 'next-dynamic', namespace: 'dynamic' }));
      build.onLoad({ filter: /.*/, namespace: 'dynamic' }, () => ({ contents: 'export {dynamic as default} from ' + JSON.stringify(runtime), loader: 'tsx', resolveDir: root }));
      // Servermodule laufen hier nicht; die Seiten bekommen eine leere Fassung.
      build.onResolve({ filter: /^(server-only|next-auth(\/next)?|next\/headers|next\/server|@\/lib\/(server-discord-token|guild-auth|auth|internal-claims))$/ }, () => ({ path: 'server', namespace: 'server' }));
      build.onLoad({ filter: /.*/, namespace: 'server' }, () => ({ contents: 'module.exports=new Proxy({},{get:(_,key)=>key==="__esModule"?true:async()=>({allowed:true})})', loader: 'js' }));
      build.onResolve({ filter: /^next\/image$/ }, () => ({ path: 'next-image', namespace: 'image' }));
      build.onLoad({ filter: /.*/, namespace: 'image' }, () => ({ contents: 'import React from "react";export default function Image({unoptimized,fill,priority,...props}){return <img {...props}/>}', loader: 'jsx', resolveDir: root }));
    } }],
  });
  const postcss = require(root + '/node_modules/postcss');
  for (const file of ['app.css', 'tailwind.css']) fs.writeFileSync(out + '/' + file, (await postcss([require(root + '/postcss/desktop-motion.cjs')(), require(root + '/postcss/light-theme.cjs')()]).process(fs.readFileSync(out + '/' + file, 'utf8'), { from: out + '/' + file })).css);
  const server = http.createServer((request, response) => {
    let name = decodeURIComponent(request.url.split('?')[0]);
    const brand = name.match(/^\/brand-assets\/(\w+)\//);
    if (brand) name = '/' + (Object.entries(BRAND).find(([, asset]) => asset.hash === brand[1])?.[0] || 'fehlt.png');
    const file = ['/app.js', '/app.css', '/tailwind.css'].includes(name) ? out + name : /^\/[\p{L}\w ./@-]+\.\w+$/u.test(name) && !name.includes('..') ? root + '/public' + name : '';
    if (file && fs.existsSync(file)) { response.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream'); return response.end(fs.readFileSync(file)); }
    if (name.startsWith('/api/')) { response.setHeader('content-type', 'application/json'); return response.end('{"emojis":[]}'); }
    if (path.extname(name)) { response.statusCode = 404; return response.end(); }
    response.setHeader('content-type', 'text/html');
    response.end('<!doctype html><html lang="de" data-theme="dark"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/tailwind.css"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const executablePath = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find(file => fs.existsSync(file));
  const browser = await tooling('playwright').chromium.launch({ headless: true, executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const origin = 'http://127.0.0.1:' + server.address().port;
  return {
    origin, browser, root,
    async page(options = {}, setup) {
      const context = await browser.newContext({ locale: 'de-DE', viewport: { width: 1280, height: 860 }, ...options });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      page.problems = [];
      page.on('pageerror', error => page.problems.push(error.message));
      await page.addInitScript(() => { localStorage.setItem('language', 'de'); document.addEventListener('DOMContentLoaded', () => { document.documentElement.lang = localStorage.getItem('language') || 'de'; }); });
      if (setup) await page.addInitScript(setup.script, setup.data);
      return page;
    },
    async stop() { await browser.close(); server.close(); fs.rmSync(out, { recursive: true, force: true }); },
  };
}
module.exports = { start, tooling };
