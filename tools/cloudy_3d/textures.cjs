/** Draws every garment of the live artwork as a flat texture for the 3D model. */
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2], tools = process.env.CLOUDTIX_BROWSER_TOOLS;
const need = name => require(require.resolve(name, { paths: [tools, path.resolve(__dirname, '../../dashboard')].filter(Boolean) }));
const root = path.resolve(__dirname, '../../dashboard');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const bundle = path.join(out, 'clothing.cjs');
  await need('esbuild').build({ stdin: { contents: `import {renderToStaticMarkup as r} from 'react-dom/server';import {CloudyClothingArt} from '@/components/cloudy/cloudy-clothing';import {CLOUDY_OUTFITS} from '@/lib/cloudy-accessories';module.exports=Object.fromEntries(CLOUDY_OUTFITS.filter(o=>o.id!=='none').map((o,i)=>[o.id,r(<CloudyClothingArt outfit={o.id}/>,{identifierPrefix:'t'+i})]));`, loader: 'tsx', resolveDir: root }, bundle: true, platform: 'node', jsx: 'automatic', alias: { '@': root }, outfile: bundle, logLevel: 'error' });
  const art = require(path.resolve(bundle)), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1400, height: 1450 } });
  for (const [id, markup] of Object.entries(art)) {
    // Art coordinates: x -10 to 130, y -45 to 100. model.py uses the same frame.
    await page.setContent(`<style>body{margin:0}</style><svg width="1400" height="1450" viewBox="-10 -45 140 145" fill="none">${markup}</svg>`);
    await page.screenshot({ path: path.join(out, id + '.png'), omitBackground: true });
  }
  await browser.close(); fs.rmSync(bundle);
})();
